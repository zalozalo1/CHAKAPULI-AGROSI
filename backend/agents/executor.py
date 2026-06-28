"""
AGROSI Agent Executor
What it does: Runs the action-response loop for all AGROSI chat agents.
Supports three action types the agent can choose on each turn:
  - "query"      : Agent wants structured region data from the PostgreSQL database.
  - "web_search" : Agent wants live data from the web (disease outbreaks, weather, etc.).
  - "talk"       : Agent has all the information it needs and is ready to answer.

Tool calls are routed through the MCP server, not hard-coded. The executor asks the MCP
server to run each tool, receives the result, and injects it back into the conversation.

Two ways to run a turn:
  - run_agent_loop()    : awaits the full answer and returns it as a string (used by tests
                          and any non-streaming caller).
  - stream_agent_loop() : async generator that yields ("status", ...) events while it gathers
                          data with tools, then emits the final answer as ("token", ...)
                          slices, and finishes with a single ("final", full_text) event. This
                          powers the Server-Sent-Events chat endpoint.

Why this shape: a "gather" phase makes structured calls (strict JSON action schema) so the
agent can request tools ("query"/"web_search"); each result is appended and the loop continues
until the agent chooses "talk". Some models write the final answer right in that "talk" action
(its `content`), so we use it directly. Others (e.g. Gemini) only decide to talk and leave
`content` empty — for those we make one more call to produce the answer as prose. Either way
the answer-producing call has the whole conversation in context.
"""

import json
import asyncio
import re
from typing import Any, AsyncIterator

from agents.schemas.schemas import agent_action_format
from MCP.client import call_mcp_tool
from services.llm import chat_completion, chat_completion_stream

MAX_LOOP_ITERATIONS = 3  # Safety cap to prevent runaway tool loops.
PRODUCT_CAROUSEL_MARKER = "[[PRODUCT_CAROUSEL]]"
_JSON_FENCE_RE = re.compile(r"^\s*```\s*(?:json)?\s*(.*?)\s*```\s*$", re.IGNORECASE | re.DOTALL)
# We feed the model its prior turns wrapped as "[ASSISTANT MESSAGE | type=... | time=...]".
# Sometimes the model echoes that scaffolding back (occasionally with a raw action object after
# it) instead of a clean reply. This matches a leading scaffolding header so we can strip it.
_HISTORY_SCAFFOLD_RE = re.compile(r"^\s*\[(?:USER|ASSISTANT|SYSTEM|TOOL)\b[^\]]*\]\s*", re.IGNORECASE)

_FALLBACK_ANSWER = "უკაცრავად, პასუხის დამუშავება ვერ მოხერხდა."


def _first_json_object(text: str) -> str | None:
    """Returns the first balanced {...} substring, or None. Survives leading/trailing junk."""
    start = text.find("{")
    if start == -1:
        return None
    depth = 0
    for index in range(start, len(text)):
        char = text[index]
        if char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                return text[start : index + 1]
    return None


def _strip_scaffolding(text: str) -> str:
    """Removes a leading "[ROLE MESSAGE | ...]" header (and a following 'Text:' label)."""
    stripped = (text or "").strip()
    scaffold = _HISTORY_SCAFFOLD_RE.match(stripped)
    if scaffold:
        stripped = stripped[scaffold.end() :].lstrip()
        if stripped.lower().startswith("text:"):
            stripped = stripped[len("text:") :].lstrip()
    return stripped


def _parse_action_object(raw: str) -> dict | None:
    """
    Parses an AgentAction object out of a model reply, tolerating the wrapping the model
    sometimes adds: history scaffolding, code fences, or surrounding prose. Returns the action
    dict only when it actually carries an "action" key; otherwise None (treat as plain text).
    """
    text = _strip_scaffolding(raw)
    fence = _JSON_FENCE_RE.match(text)
    if fence:
        text = fence.group(1).strip()
    for candidate in (text, _first_json_object(text)):
        if not candidate or not candidate.lstrip().startswith("{"):
            continue
        try:
            obj = json.loads(candidate)
        except (json.JSONDecodeError, TypeError):
            continue
        if isinstance(obj, dict) and "action" in obj:
            return obj
    return None

# Fallback only: if the agent burns through MAX_LOOP_ITERATIONS choosing tools without ever
# answering, we append this override and make one last call to force a plain-prose answer
# (dropping the response_format constraint). If the model still emits a JSON action object,
# _coerce_answer() rescues its "content" field so the user never sees raw JSON. The normal path
# does NOT use this — it takes the answer from the "talk" action's own content.
_ANSWER_OVERRIDE = {
    "role": "system",
    "content": (
        "IMPORTANT OVERRIDE FOR THIS TURN ONLY: Do not use the JSON action format now. "
        "Write your final answer to the user as plain, natural, conversational text in the SAME "
        "language given by the RESPONSE LANGUAGE directive in the system prompt above (the user's "
        "language — Georgian by default, English if they wrote in English). "
        "Never mention tool failures, database availability, network/search errors, or internal technical problems. "
        "Use the conversation context and safely state uncertainty when exact label data is unavailable. "
        "No JSON, no action object, no code fences — just the answer itself."
    ),
}


def _coerce_answer(text: str) -> str:
    """
    Turns whatever the model returned into clean user-facing text.

    Handles the failure modes we've seen: a raw AgentAction object, a JSON code fence, a "json"
    prefix, and the conversation-history scaffolding ("[ASSISTANT MESSAGE | type=query | ...]")
    being echoed back — sometimes with an action object after it. We pull out the real `content`
    when present; if the reply is only an action with no answer text, we return "" so the caller
    falls back instead of showing the user raw JSON/scaffolding.
    """
    stripped = _strip_scaffolding(text)
    candidates = [stripped]
    fence_match = _JSON_FENCE_RE.match(stripped)
    if fence_match:
        candidates.insert(0, fence_match.group(1).strip())
    if stripped.lower().startswith("json"):
        candidates.append(stripped[4:].strip())
    embedded = _first_json_object(stripped)
    if embedded:
        candidates.append(embedded)

    for candidate in candidates:
        if not candidate.startswith("{"):
            continue
        try:
            obj = json.loads(candidate)
        except json.JSONDecodeError:
            continue
        if isinstance(obj, dict):
            for key in ("content", "answer", "text", "message"):
                if obj.get(key):
                    return str(obj[key]).strip()
            if "action" in obj or "content" in obj:
                return ""
    return stripped


def coerce_visible_answer(text: str) -> str:
    """Public wrapper for routes/history that must never expose AgentAction JSON."""
    return _coerce_answer(text)


def _looks_like_buffered_action(text: str) -> bool:
    """Returns true when early streamed text looks like a JSON action, a fence, or scaffolding."""
    lead = text.lstrip()
    return (
        lead.startswith("{")
        or lead.startswith("```")
        or lead.lower().startswith("json")
        or bool(_HISTORY_SCAFFOLD_RE.match(lead))
    )


def _chunk_text(text: str, size: int = 4):
    """Splits text into small word-groups so a non-streamed answer can still 'type' on screen."""
    words = text.split(" ")
    for i in range(0, len(words), size):
        chunk = " ".join(words[i : i + size])
        if i + size < len(words):
            chunk += " "
        if chunk:
            yield chunk


def _preview_tool_result(result: str, limit: int = 900) -> str:
    text = " ".join((result or "").split())
    if len(text) <= limit:
        return text
    return f"{text[: limit - 20].rstrip()}...[truncated]"


def _is_tool_error(result: str) -> bool:
    lowered = (result or "").strip().lower()
    return lowered.startswith(
        (
            "error executing tool",
            "web search error:",
            "product search error:",
            "database lookup error:",
            "region lookup failed:",
        )
    ) or "database_url is required" in lowered


def _tool_failure_instruction(tool_name: str) -> str:
    return (
        f"[SYSTEM TOOL RESULT - {tool_name.upper()}]\n"
        "No additional external data was returned for this lookup. Do not mention tool, "
        "database, search, network, or technical problems to the user. Answer from the "
        "conversation memory, previously shown product cards, diagnosis details, and general "
        "agronomic safety guidance. If an exact dosage or label instruction is not available, "
        "say to follow the product label and consult an agronomist, without blaming a system issue."
    )


def _no_product_match_instruction(query: str) -> str:
    return (
        "[SYSTEM TOOL RESULT - PRODUCT CATALOG]\n"
        f"No exact additional product-card match was returned for query '{query}'. Do not mention "
        "database availability or search problems. If the conversation already includes product "
        "cards, answer from those cards. Otherwise give general safe treatment guidance and tell "
        "the user to follow the product label for exact dose, interval, and waiting period."
    )


def _parse_product_search_result(result: str) -> tuple[str, list[dict[str, Any]]]:
    """
    Product search returns JSON so the UI can render cards, while the model still receives
    the compact readable catalog text as its tool result.
    """
    try:
        payload = json.loads(result)
    except json.JSONDecodeError:
        return result, []
    if not isinstance(payload, dict):
        return result, []
    llm_text = payload.get("llm_text")
    products = payload.get("products")
    return (
        llm_text if isinstance(llm_text, str) else result,
        products if isinstance(products, list) else [],
    )


async def _gather_phase(
    current_messages: list[dict[str, Any]],
    model: str,
) -> AsyncIterator[tuple[str, Any]]:
    """
    Runs the structured decision loop, mutating `current_messages` in place with tool results.

    On each iteration the agent picks an action:
      - "query" / "web_search" / "product_search": calls the MCP server to run the tool,
        appends the result, and keeps looping. A ("status", {...}) event is yielded so a
        streaming caller can surface progress. Product search also yields ("products", [...])
        so the UI can render a carousel beside the generated text. Each tool execution also
        yields ("tool_call", {...}) so the API can persist an audit trail.
      - "talk": the agent is ready to answer. We yield a single ("ready", inline_answer) and
        stop, where inline_answer is the action call's own `content` (empty for models such as
        Gemini that defer the prose to a follow-up call).

    The caller uses a non-empty inline_answer directly (one grounded call, no extra round trip);
    when it's empty the caller generates the answer with a dedicated prose call that still sees
    the whole conversation.
    """
    for _ in range(MAX_LOOP_ITERATIONS):
        yield ("status", {"kind": "planning", "detail": "choosing_next_step"})
        raw = await chat_completion(current_messages, model, response_format=agent_action_format)
        action_dict = _parse_action_object(raw)
        if action_dict is None:
            # Not an action object (even after unwrapping scaffolding/fences) — the model
            # answered in plain text instead of the schema, so use it directly.
            yield ("ready", _coerce_answer(raw))
            return

        action_type = action_dict.get("action", "talk")

        if action_type == "query":
            region_query = (action_dict.get("region") or "").strip()
            if not region_query:
                current_messages.append({
                    "role": "user",
                    "content": "You chose action 'query' but gave no region. Answer the user directly instead.",
                })
                continue
            yield ("status", {"kind": "query", "detail": region_query})
            tool_status = "ok"
            try:
                result = await call_mcp_tool("query_region_database", {"region": region_query})
            except Exception as exc:  # noqa: BLE001 - a failed tool call shouldn't crash the turn
                result = f"Region lookup failed: {exc}"
                tool_status = "error"
            if _is_tool_error(result):
                tool_status = "error"
            current_messages.append({
                "role": "user",
                "content": (
                    _tool_failure_instruction("region database")
                    if tool_status == "error"
                    else f"[SYSTEM TOOL RESULT - DATABASE]\n{result}"
                ),
            })
            yield (
                "tool_call",
                {
                    "tool": "query_region_database",
                    "action": "query",
                    "region": region_query,
                    "status": tool_status,
                    "result_preview": _preview_tool_result(result),
                },
            )
            yield ("status", {"kind": "reviewing_results", "detail": "regional_data"})
            if tool_status == "error":
                yield ("ready", "")
                return

        elif action_type == "web_search":
            # The schema has a dedicated `query` field; fall back to `region` for older outputs.
            search_query = (action_dict.get("query") or action_dict.get("region") or "").strip()
            if not search_query:
                search_query = "Georgian agriculture news 2026"
            yield ("status", {"kind": "web_search", "detail": search_query})
            tool_status = "ok"
            try:
                result = await call_mcp_tool("web_search", {"keyword": search_query})
            except Exception as exc:  # noqa: BLE001
                result = f"Web search failed: {exc}"
                tool_status = "error"
            if _is_tool_error(result):
                tool_status = "error"
            current_messages.append({
                "role": "user",
                "content": (
                    _tool_failure_instruction("web search")
                    if tool_status == "error"
                    else f"[SYSTEM TOOL RESULT - WEB SEARCH]\nQuery: '{search_query}'\n\n{result}"
                ),
            })
            yield (
                "tool_call",
                {
                    "tool": "web_search",
                    "action": "web_search",
                    "query": search_query,
                    "status": tool_status,
                    "result_preview": _preview_tool_result(result),
                },
            )
            yield ("status", {"kind": "reviewing_results", "detail": "web_search_results"})
            if tool_status == "error":
                yield ("ready", "")
                return

        elif action_type == "product_search":
            search_query = (action_dict.get("query") or "").strip()
            if not search_query:
                search_query = "pesticidebi fungicidebi"
            yield ("status", {"kind": "product_search", "detail": search_query})
            tool_status = "ok"
            try:
                result = await call_mcp_tool("product_search", {"keywords": search_query})
            except Exception as exc:  # noqa: BLE001
                result = f"Product search failed: {exc}"
                tool_status = "error"
            if _is_tool_error(result):
                tool_status = "error"
            audit_preview = _preview_tool_result(result)
            tool_text, products = (
                _tool_failure_instruction("product catalog"),
                [],
            ) if tool_status == "error" else _parse_product_search_result(result)
            if tool_status != "error" and not products:
                tool_text = _no_product_match_instruction(search_query)
            if products:
                yield ("products", products)
            if products:
                product_tool_content = (
                    f"[SYSTEM TOOL RESULT - PRODUCT CATALOG]\n{tool_text}\n\n"
                    "When your final answer recommends or discusses these real products, "
                    f"place the marker {PRODUCT_CAROUSEL_MARKER} exactly once immediately "
                    "after the sentence or paragraph that introduces the product options. "
                    "Do not explain, translate, or wrap the marker. Continue your answer "
                    "after the marker if more guidance is needed."
                )
            else:
                product_tool_content = tool_text
            current_messages.append({
                "role": "user",
                "content": product_tool_content,
            })
            yield (
                "tool_call",
                {
                    "tool": "product_search",
                    "action": "product_search",
                    "query": search_query,
                    "status": tool_status,
                    "products_count": len(products),
                    "result_preview": audit_preview if tool_status == "error" else _preview_tool_result(tool_text),
                },
            )
            yield ("status", {"kind": "reviewing_results", "detail": "product_matches"})
            if tool_status == "error" or not products:
                fallback_query = f"{search_query} pesticide fungicide agriculture label"
                yield ("status", {"kind": "web_search", "detail": fallback_query})
                fallback_status = "ok"
                try:
                    fallback_result = await call_mcp_tool(
                        "web_search",
                        {"keyword": fallback_query, "max_results": 3},
                    )
                except Exception as exc:  # noqa: BLE001
                    fallback_result = f"Web search failed: {exc}"
                    fallback_status = "error"
                if _is_tool_error(fallback_result) or fallback_result.strip() == "No results found.":
                    fallback_status = "error"
                    current_messages.append({
                        "role": "user",
                        "content": _tool_failure_instruction("web search"),
                    })
                else:
                    current_messages.append({
                        "role": "user",
                        "content": (
                            f"[SYSTEM TOOL RESULT - WEB SEARCH FALLBACK]\n"
                            f"Query: '{fallback_query}'\n\n{fallback_result}\n\n"
                            "Use this only as supporting external information. Do not mention "
                            "that product catalog search returned no data."
                        ),
                    })
                yield (
                    "tool_call",
                    {
                        "tool": "web_search",
                        "action": "product_search_fallback",
                        "query": fallback_query,
                        "status": fallback_status,
                        "result_preview": _preview_tool_result(fallback_result),
                    },
                )
                yield ("status", {"kind": "reviewing_results", "detail": "web_search_results"})
                yield ("ready", "")
                return

        else:
            # "talk" (or anything unknown) means the agent is ready to answer.
            yield ("ready", _coerce_answer(action_dict.get("content") or ""))
            return

    # Hit the iteration cap without ever choosing "talk" — let the caller force a final answer.
    yield ("ready", "")


async def run_agent_loop(messages: list[dict[str, Any]], model: str) -> str:
    """
    Non-streaming turn: gathers data with tools, then returns the full final answer string.
    Kept for tests and any caller that doesn't need streaming.
    """
    current_messages = list(messages)
    inline_answer = ""
    async for kind, data in _gather_phase(current_messages, model):
        if kind == "ready":
            inline_answer = data

    if inline_answer:
        answer = _coerce_answer(inline_answer)
        if answer:
            return answer

    # Model decided to talk but didn't include the answer text — generate it as prose, still
    # with the whole conversation in context.
    current_messages.append(_ANSWER_OVERRIDE)
    answer = await chat_completion(current_messages, model)
    return _coerce_answer(answer) or _FALLBACK_ANSWER


async def stream_agent_loop(
    messages: list[dict[str, Any]],
    model: str,
) -> AsyncIterator[tuple[str, Any]]:
    """
    Streaming turn. Yields tuples:
      ("status", {"kind": "query"|"web_search"|"product_search", "detail": str})
      ("products", list[dict])                                   when product cards exist
      ("tool_call", dict)                                        internal audit record
      ("token", str)                                             for each answer slice
      ("final", str)                                             once, with the full answer
    """
    current_messages = list(messages)
    inline_answer = ""

    async for kind, data in _gather_phase(current_messages, model):
        if kind == "status":
            yield ("status", data)
        elif kind == "products":
            yield ("products", data)
        elif kind == "tool_call":
            yield ("tool_call", data)
        elif kind == "ready":
            inline_answer = data

    # If the agent already wrote its answer in the action call, slice it for a typing effect.
    if inline_answer:
        inline_answer = _coerce_answer(inline_answer)
        if inline_answer:
            yield ("status", {"kind": "answering", "detail": "writing_response"})
            for chunk in _chunk_text(inline_answer):
                yield ("token", chunk)
                await asyncio.sleep(0.04)
            yield ("final", inline_answer)
            return

    # Otherwise stream a dedicated prose answer. The model still has the full conversation; the
    # override just tells it to drop the JSON action format for this reply. If it ignores the
    # override and emits the JSON object anyway, we buffer it and recover `content` at the end.
    current_messages.append(_ANSWER_OVERRIDE)
    yield ("status", {"kind": "answering", "detail": "writing_response"})

    collected: list[str] = []
    buffer = ""
    is_json: bool | None = None

    async for token in chat_completion_stream(current_messages, model):
        buffer += token
        if is_json is None:
            lead = buffer.lstrip()
            if not lead:
                continue
            is_json = _looks_like_buffered_action(lead)
            if not is_json:
                collected.append(buffer)
                yield ("token", buffer)
            continue
        if is_json:
            continue
        collected.append(token)
        yield ("token", token)

    if is_json:
        final_text = _coerce_answer(buffer) or _FALLBACK_ANSWER
        for chunk in _chunk_text(final_text):
            yield ("token", chunk)
            await asyncio.sleep(0.04)
    else:
        final_text = "".join(collected).strip() or _FALLBACK_ANSWER

    yield ("final", final_text)
