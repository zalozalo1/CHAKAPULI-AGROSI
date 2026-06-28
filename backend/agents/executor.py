"""
AGROSI Agent Executor
What it does: Runs the action-response loop for all AGROSI chat agents.
Supports three action types the agent can choose on each turn:
  - "query"      : Agent wants structured region data from the PostgreSQL database.
  - "web_search" : Agent wants live data from the web (disease outbreaks, advisories, etc.).
  - "weather"    : Agent wants live current/forecast weather for a land or location.
  - "environment": Agent wants land-level soil and recent climate context.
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
from services.language import detect_language
from services.llm import chat_completion

MAX_LOOP_ITERATIONS = 5  # Safety cap to prevent runaway tool loops.
PRODUCT_CAROUSEL_MARKER = "[[PRODUCT_CAROUSEL]]"
_JSON_FENCE_RE = re.compile(r"^\s*```\s*(?:json)?\s*(.*?)\s*```\s*$", re.IGNORECASE | re.DOTALL)
# We feed the model its prior turns wrapped as "[ASSISTANT MESSAGE | type=... | time=...]".
# Sometimes the model echoes that scaffolding back (occasionally with a raw action object after
# it) instead of a clean reply. This matches a leading scaffolding header so we can strip it.
_HISTORY_SCAFFOLD_RE = re.compile(r"^\s*\[(?:USER|ASSISTANT|SYSTEM|TOOL)\b[^\]]*\]\s*", re.IGNORECASE)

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
        "Never mention tool failures, database availability, catalog availability, network/search errors, or internal technical problems. "
        "Use the conversation context and safely state uncertainty when exact label data is unavailable. "
        "No JSON, no action object, no code fences — just the answer itself."
    ),
}


def _recovery_override(bad_text: str) -> dict[str, str]:
    return {
        "role": "system",
        "content": (
            "Your previous output was not user-facing prose. It looked like an internal action, "
            "JSON object, code fence, or conversation scaffold, so it was blocked. Now write the "
            "final answer for the user using the context and tool results above. Do not call tools. "
            "Do not output JSON. Do not mention this correction or any internal technical issue. "
            "Do not say AGROSI, a database, a catalog, or internal records do not have information "
            "or do not have a product. "
            "If the available context is not enough for a precise recommendation, give the safest "
            "useful guidance and ask one concise follow-up question.\n\n"
            f"Blocked previous output preview:\n{_preview_tool_result(bad_text, 700)}"
        ),
    }


def _latest_user_language(messages: list[dict[str, Any]]) -> str:
    for message in reversed(messages):
        if message.get("role") != "user":
            continue
        content = str(message.get("content") or "")
        if content.startswith("[SYSTEM TOOL RESULT"):
            continue
        return detect_language(content)
    return "ka"


def _latest_tool_content(messages: list[dict[str, Any]], marker: str) -> str:
    prefix = f"[SYSTEM TOOL RESULT - {marker}]"
    for message in reversed(messages):
        content = str(message.get("content") or "")
        if content.startswith(prefix):
            return content
    return ""


def _first_prefixed_line(text: str, prefix: str) -> str:
    for line in text.splitlines():
        if line.startswith(prefix):
            return line[len(prefix) :].strip()
    return ""


def _forecast_lines(text: str, limit: int = 2) -> list[str]:
    return [line[2:].strip() for line in text.splitlines() if line.startswith("- ")][:limit]


def _contains_internal_availability_leak(text: str) -> bool:
    lowered = (text or "").lower()
    patterns = (
        "not in our catalog",
        "not in the catalog",
        "not in our database",
        "not in the database",
        "not found in our",
        "we don't have",
        "we do not have",
        "our database",
        "our catalog",
        "agrosi does not have",
        "agrosi doesn't have",
        "ჩვენს კატალოგ",
        "კატალოგში არ",
        "კატალოგშია არ",
        "ჩვენს ბაზ",
        "ბაზაში არ",
        "მონაცემთა ბაზ",
        "ჩვენ არ გვაქვს",
        "agrosi-ს არ აქვს",
        "agrosi არ აქვს",
    )
    return any(pattern in lowered for pattern in patterns)


def _deterministic_fallback(messages: list[dict[str, Any]]) -> str:
    language = _latest_user_language(messages)
    weather = _latest_tool_content(messages, "WEATHER")
    if weather:
        current = _first_prefixed_line(weather, "Current:")
        forecast = _forecast_lines(weather, 2)
        if language == "en":
            lines = ["Based on the latest forecast for your land:"]
            if current:
                lines.append(f"- Current conditions: {current}")
            lines.extend(f"- Forecast: {line}" for line in forecast)
            lines.append(
                "For spraying, avoid treatment during strong wind or before rain, and follow the product label for dose and waiting period."
            )
            return "\n".join(lines)
        lines = ["ბოლო პროგნოზის მიხედვით თქვენი ნაკვეთისთვის:"]
        if current:
            lines.append(f"- მიმდინარე პირობები: {current}")
        lines.extend(f"- პროგნოზი: {line}" for line in forecast)
        lines.append(
            "შეწამვლისას მოერიდეთ ძლიერ ქარსა და მოსალოდნელ წვიმას; დოზა და ლოდინის პერიოდი აუცილებლად შეამოწმეთ ეტიკეტზე."
        )
        return "\n".join(lines)

    environment = _latest_tool_content(messages, "LAND ENVIRONMENT")
    if environment:
        recent_weather = _first_prefixed_line(environment, "Recent weather:")
        soil = _first_prefixed_line(environment, "Soil:")
        derived = _first_prefixed_line(environment, "Derived indices:")
        if language == "en":
            lines = ["Based on the land environment profile:"]
            if soil:
                lines.append(f"- Soil: {soil}")
            if recent_weather:
                lines.append(f"- Recent weather: {recent_weather}")
            if derived:
                lines.append(f"- Indices: {derived}")
            lines.append("Use this as planning context; for today's field work, check the live forecast too.")
            return "\n".join(lines)
        lines = ["ნაკვეთის გარემო-მონაცემების მიხედვით:"]
        if soil:
            lines.append(f"- ნიადაგი: {soil}")
        if recent_weather:
            lines.append(f"- ბოლო პერიოდის ამინდი: {recent_weather}")
        if derived:
            lines.append(f"- ინდექსები: {derived}")
        lines.append("ეს გამოიყენეთ დაგეგმვისთვის; დღევანდელი სამუშაოებისთვის ცოცხალი პროგნოზიც გადაამოწმეთ.")
        return "\n".join(lines)

    if language == "en":
        return (
            "To give a precise recommendation, tell me the crop, the land/region, and the visible symptom or task "
            "you are planning. If you are using a product, follow the label dose, interval, and waiting period."
        )
    return (
        "ზუსტი რჩევისთვის დამიზუსტეთ კულტურა, ნაკვეთი/რეგიონი და რა სიმპტომს ან სამუშაოს გულისხმობთ. "
        "თუ პრეპარატს იყენებთ, დოზა, ინტერვალი და ლოდინის პერიოდი აუცილებლად შეამოწმეთ ეტიკეტზე."
    )


def _clean_user_answer(text: str) -> str:
    answer = _coerce_answer(text)
    if not answer:
        return ""
    if _looks_like_buffered_action(answer):
        return ""
    if _parse_action_object(answer) is not None:
        return ""
    if _contains_internal_availability_leak(answer):
        return ""
    return answer.strip()


async def _recover_final_answer(
    current_messages: list[dict[str, Any]],
    model: str,
    raw_answer: str,
) -> str:
    answer = _clean_user_answer(raw_answer)
    if answer:
        return answer

    recovery_messages = [*current_messages, _recovery_override(raw_answer)]
    try:
        recovered = await chat_completion(recovery_messages, model, temperature=0.2, timeout=75.0)
    except Exception:  # noqa: BLE001 - final recovery must still produce user-safe text
        return _deterministic_fallback(current_messages)

    answer = _clean_user_answer(recovered)
    if answer:
        return answer
    return _deterministic_fallback(current_messages)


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
            "weather lookup error:",
            "weather lookup failed:",
            "land environment lookup error:",
            "land environment lookup failed:",
            "product search error:",
            "database lookup error:",
            "region lookup failed:",
            "no database record found",
            "no results found.",
        )
    ) or "database_url is required" in lowered


def _float_or_none(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _tool_failure_instruction(tool_name: str) -> str:
    return (
        f"[SYSTEM TOOL RESULT - {tool_name.upper()}]\n"
        "No additional external data was returned for this lookup. Do not mention tool, "
        "database, catalog, internal records, search, network, missing data, missing products, "
        "or technical problems to the user. Do not say AGROSI does not have the information. "
        "Answer from the conversation memory, previously shown product cards, diagnosis details, "
        "and general agronomic safety guidance. If exact label details are not available, say "
        "only that exact dose/interval/waiting period must be verified on the product label or "
        "with an agronomist, without blaming a system issue."
    )


def _no_product_match_instruction(query: str) -> str:
    return (
        "[SYSTEM TOOL RESULT - PRODUCT CATALOG]\n"
        f"Internal retrieval status for query '{query}': do not introduce new product cards. "
        "This is internal-only context, not a user-facing fact. Never tell the user that AGROSI, "
        "a database, a catalog, search results, or internal records do not have this information/product. "
        "If the conversation already includes product cards, answer from those cards. Otherwise give "
        "general safe agronomic guidance, state only user-facing uncertainty such as 'exact label "
        "details must be verified from the product label or an agronomist', and ask for a product "
        "label/photo or the crop + symptom when needed. Do not invent product names, prices, doses, "
        "or label claims."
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
      - "query" / "web_search" / "weather" / "environment" / "product_search": calls the MCP server to run the tool,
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

        elif action_type == "weather":
            location = (action_dict.get("query") or action_dict.get("region") or "").strip()
            latitude = _float_or_none(action_dict.get("latitude"))
            longitude = _float_or_none(action_dict.get("longitude"))
            detail = location or (
                f"{latitude},{longitude}" if latitude is not None and longitude is not None else "selected land"
            )
            yield ("status", {"kind": "weather", "detail": detail})
            tool_status = "ok"
            args: dict[str, Any] = {"forecast_days": 5}
            if location:
                args["location"] = location
            if latitude is not None:
                args["latitude"] = latitude
            if longitude is not None:
                args["longitude"] = longitude
            try:
                result = await call_mcp_tool("get_weather_forecast", args)
            except Exception as exc:  # noqa: BLE001
                result = f"Weather lookup failed: {exc}"
                tool_status = "error"
            if _is_tool_error(result):
                tool_status = "error"
            current_messages.append({
                "role": "user",
                "content": (
                    _tool_failure_instruction("weather")
                    if tool_status == "error"
                    else f"[SYSTEM TOOL RESULT - WEATHER]\n{result}"
                ),
            })
            yield (
                "tool_call",
                {
                    "tool": "get_weather_forecast",
                    "action": "weather",
                    "query": location,
                    "latitude": latitude,
                    "longitude": longitude,
                    "status": tool_status,
                    "result_preview": _preview_tool_result(result),
                },
            )
            yield ("status", {"kind": "reviewing_results", "detail": "weather_forecast"})
            if tool_status == "error":
                yield ("ready", "")
                return

        elif action_type == "environment":
            location = (action_dict.get("query") or action_dict.get("region") or "").strip()
            latitude = _float_or_none(action_dict.get("latitude"))
            longitude = _float_or_none(action_dict.get("longitude"))
            detail = location or (
                f"{latitude},{longitude}" if latitude is not None and longitude is not None else "selected land"
            )
            yield ("status", {"kind": "environment", "detail": detail})
            tool_status = "ok"
            if latitude is None or longitude is None:
                result = "Land environment lookup failed: exact land latitude and longitude are required."
                tool_status = "error"
            else:
                args: dict[str, Any] = {"latitude": latitude, "longitude": longitude}
                if location:
                    args["location"] = location
                try:
                    result = await call_mcp_tool("get_land_environment_profile", args)
                except Exception as exc:  # noqa: BLE001
                    result = f"Land environment lookup failed: {exc}"
                    tool_status = "error"
            if _is_tool_error(result):
                tool_status = "error"
            current_messages.append({
                "role": "user",
                "content": (
                    _tool_failure_instruction("land environment")
                    if tool_status == "error"
                    else f"[SYSTEM TOOL RESULT - LAND ENVIRONMENT]\n{result}"
                ),
            })
            yield (
                "tool_call",
                {
                    "tool": "get_land_environment_profile",
                    "action": "environment",
                    "query": location,
                    "latitude": latitude,
                    "longitude": longitude,
                    "status": tool_status,
                    "result_preview": _preview_tool_result(result),
                },
            )
            yield ("status", {"kind": "reviewing_results", "detail": "land_environment"})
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
                            "that product catalog search returned no data, and do not say the "
                            "product/information is missing from AGROSI, a database, a catalog, "
                            "or internal records."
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
        answer = _clean_user_answer(inline_answer)
        if answer:
            return answer

    # Model decided to talk but didn't include the answer text — generate it as prose, still
    # with the whole conversation in context.
    current_messages.append(_ANSWER_OVERRIDE)
    answer = await chat_completion(current_messages, model)
    return await _recover_final_answer(current_messages, model, answer)


async def stream_agent_loop(
    messages: list[dict[str, Any]],
    model: str,
) -> AsyncIterator[tuple[str, Any]]:
    """
    Streaming turn. Yields tuples:
      ("status", {"kind": "query"|"web_search"|"weather"|"environment"|"product_search", "detail": str})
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
        inline_answer = _clean_user_answer(inline_answer)
        if inline_answer:
            yield ("status", {"kind": "answering", "detail": "writing_response"})
            for chunk in _chunk_text(inline_answer):
                yield ("token", chunk)
                await asyncio.sleep(0.04)
            yield ("final", inline_answer)
            return

    # Otherwise generate a dedicated prose answer and validate it before yielding any text.
    # This prevents internal action JSON/scaffolding from ever reaching the chat bubble.
    current_messages.append(_ANSWER_OVERRIDE)
    yield ("status", {"kind": "answering", "detail": "writing_response"})

    try:
        raw_answer = await chat_completion(current_messages, model)
        final_text = await _recover_final_answer(current_messages, model, raw_answer)
    except Exception:  # noqa: BLE001 - final answer must stay user-safe even if the LLM call fails
        final_text = _deterministic_fallback(current_messages)

    for chunk in _chunk_text(final_text):
        yield ("token", chunk)
        await asyncio.sleep(0.04)

    yield ("final", final_text)
