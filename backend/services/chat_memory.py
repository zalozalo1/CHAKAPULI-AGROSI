import json
import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from agents.schemas.schemas import session_memory_format
from config.config import CHAT_MEMORY_MODEL
from models.chat import ChatMessage, ChatSession, utc_now
from services.llm import chat_completion


MEMORY_KEYS = (
    "conversation_facts",
    "user_profile",
    "farm_context",
    "diagnoses",
    "products_shown",
    "images",
    "tool_calls",
    "open_questions",
    "preferences",
    "safety_notes",
)
PRODUCT_CAROUSEL_MARKER = "[[PRODUCT_CAROUSEL]]"
MAX_SUMMARY_CHARS = 7000
MAX_MEMORY_ITEMS_PER_KEY = 18
MAX_RECENT_MESSAGE_CHARS = 3500
MAX_COMPACTION_MESSAGE_CHARS = 2200


_JSON_FENCE_RE = re.compile(r"^\s*```(?:json)?\s*(.*?)\s*```\s*$", re.IGNORECASE | re.DOTALL)


def _clip(text: str, limit: int) -> str:
    text = (text or "").strip()
    if len(text) <= limit:
        return text
    return f"{text[: limit - 80].rstrip()}\n...[truncated for memory compaction]..."


def _limit_summary(text: str) -> str:
    text = (text or "").strip()
    if len(text) <= MAX_SUMMARY_CHARS:
        return text
    head = text[: MAX_SUMMARY_CHARS // 2].rstrip()
    tail = text[-(MAX_SUMMARY_CHARS // 2) :].lstrip()
    return f"{head}\n...[older compact memory trimmed]...\n{tail}"


def _iso(value: Any) -> str:
    if not value:
        return "unknown"
    try:
        return value.isoformat()
    except AttributeError:
        return str(value)


def _clean_message_content(content: str) -> str:
    return (content or "").replace(PRODUCT_CAROUSEL_MARKER, "[product cards shown]")


def _normalise_structured_memory(value: Any) -> dict[str, list[str]]:
    memory: dict[str, list[str]] = {key: [] for key in MEMORY_KEYS}
    if not isinstance(value, dict):
        return memory

    for key in MEMORY_KEYS:
        raw_items = value.get(key)
        if raw_items is None:
            continue
        if not isinstance(raw_items, list):
            raw_items = [raw_items]
        for item in raw_items:
            text = str(item).strip()
            if text and text not in memory[key]:
                memory[key].append(_clip(text, 500))
            if len(memory[key]) >= MAX_MEMORY_ITEMS_PER_KEY:
                break
    return memory


def _append_unique(memory: dict[str, list[str]], key: str, value: str, limit: int = MAX_MEMORY_ITEMS_PER_KEY) -> None:
    text = _clip(value, 500)
    if not text:
        return
    bucket = memory.setdefault(key, [])
    if text not in bucket:
        bucket.append(text)
    if len(bucket) > limit:
        del bucket[:-limit]


def _merge_structured_memory(*items: Any) -> dict[str, list[str]]:
    merged: dict[str, list[str]] = {key: [] for key in MEMORY_KEYS}
    for item in items:
        normalised = _normalise_structured_memory(item)
        for key, values in normalised.items():
            for value in values:
                _append_unique(merged, key, value)
    return merged


def _format_protocol_items(items: Any, label: str) -> str:
    if not isinstance(items, list) or not items:
        return ""
    return f"{label}: " + "; ".join(str(item).strip() for item in items[:4] if str(item).strip())


def _diagnosis_fact(report: Any) -> str:
    if not isinstance(report, dict):
        return ""

    plant = report.get("plant_name") or "unknown plant"
    status = report.get("overall_status") or "unknown status"
    confidence = report.get("health_confidence")
    parts = [f"Plant diagnosis: {plant}; status={status}"]
    if isinstance(confidence, (int, float)):
        parts.append(f"confidence={confidence:.0%}")
    if report.get("non_plant_reason"):
        parts.append(f"non_plant_reason={report['non_plant_reason']}")

    condition_facts: list[str] = []
    for condition in (report.get("top_conditions") or [])[:4]:
        if not isinstance(condition, dict):
            continue
        name = condition.get("condition_name") or "unknown condition"
        probability = condition.get("probability_match")
        condition_parts = [str(name)]
        if isinstance(probability, (int, float)):
            condition_parts.append(f"{probability:.0%}")
        if condition.get("description"):
            condition_parts.append(_clip(str(condition["description"]), 240))
        protocol = condition.get("intervention_protocol") or {}
        if isinstance(protocol, dict):
            for label, key in (
                ("prevention", "prevention"),
                ("biological", "biological"),
                ("chemical", "chemical"),
            ):
                protocol_text = _format_protocol_items(protocol.get(key), label)
                if protocol_text:
                    condition_parts.append(protocol_text)
        condition_facts.append(" | ".join(condition_parts))

    if condition_facts:
        parts.append("conditions: " + " || ".join(condition_facts))
    return "; ".join(parts)


def _product_fact(product: Any) -> str:
    if not isinstance(product, dict):
        return ""
    parts = [f"name={product.get('name') or 'Unknown'}"]
    if product.get("summary"):
        parts.append(f"summary={product['summary']}")
    if product.get("active_ingredient"):
        parts.append(f"active={product['active_ingredient']}")
    if product.get("usage_text"):
        parts.append(f"usage={product['usage_text']}")
    if product.get("category"):
        parts.append(f"category={product['category']}")
    if product.get("subcategory"):
        parts.append(f"subcategory={product['subcategory']}")
    if product.get("price_gel") is not None:
        parts.append(f"price_gel={product['price_gel']}")
    if product.get("url"):
        parts.append(f"url={product['url']}")
    return _clip(" | ".join(parts), 650)


def _format_products(products: Any) -> str:
    if not isinstance(products, list) or not products:
        return ""
    lines = ["[PRODUCT CARDS SHOWN TO USER - REAL CATALOG DATA]"]
    for product in products[:8]:
        fact = _product_fact(product)
        if fact:
            lines.append(f"- {fact}")
    lines.append(
        "Use these as products previously shown to the user. Do not invent product names or prices; "
        "run product_search again if the user needs more/current catalog detail."
    )
    return "\n".join(lines)


def _tool_call_fact(tool_call: Any) -> str:
    if not isinstance(tool_call, dict):
        return ""
    parts = [
        f"tool={tool_call.get('tool') or tool_call.get('action') or 'unknown'}",
        f"status={tool_call.get('status') or 'unknown'}",
    ]
    for key in ("query", "region", "detail", "products_count", "result_preview"):
        value = tool_call.get(key)
        if value not in (None, ""):
            parts.append(f"{key}={_clip(str(value), 300)}")
    return " | ".join(parts)


def _format_tool_calls(tool_calls: Any) -> str:
    if not isinstance(tool_calls, list) or not tool_calls:
        return ""
    lines = ["[TOOL CALLS MADE IN THIS MESSAGE]"]
    for tool_call in tool_calls[:10]:
        fact = _tool_call_fact(tool_call)
        if fact:
            lines.append(f"- {fact}")
    return "\n".join(lines)


def format_message_for_llm(message: ChatMessage, max_chars: int = MAX_RECENT_MESSAGE_CHARS) -> str:
    lines = [
        (
            f"[{message.role.upper()} MESSAGE | type={message.message_type or 'text'} "
            f"| time={_iso(message.created_at)}]"
        )
    ]

    content = _clean_message_content(message.content)
    if content:
        lines.append(f"Text:\n{content}")
    if message.image_url:
        lines.append(f"Image shown to user: {message.image_url}")
    if message.diagnosis_report:
        diagnosis = _diagnosis_fact(message.diagnosis_report)
        if diagnosis:
            lines.append(f"[STRUCTURED DIAGNOSIS REPORT]\n{diagnosis}")
    products = _format_products(message.products)
    if products:
        lines.append(products)
    tool_calls = _format_tool_calls(message.tool_calls)
    if tool_calls:
        lines.append(tool_calls)

    return _clip("\n\n".join(lines), max_chars)


def build_recent_history(messages: list[ChatMessage]) -> list[dict[str, str]]:
    return [
        {"role": message.role, "content": format_message_for_llm(message)}
        for message in messages
        if message.role in {"user", "assistant"}
    ]


def build_session_memory_context(session: ChatSession) -> list[dict[str, str]]:
    structured_memory = _normalise_structured_memory(session.structured_memory)
    has_structured = any(structured_memory.values())
    summary = (session.memory_summary or "").strip()
    if not summary and not has_structured:
        return []

    memory_json = json.dumps(structured_memory, ensure_ascii=False, indent=2)
    content = (
        "--- COMPACT SESSION MEMORY ---\n"
        f"Older messages represented: {session.memory_message_count or 0}\n"
        f"Last compacted at: {_iso(session.memory_updated_at)}\n\n"
        "Summary of older conversation:\n"
        f"{summary or 'No natural-language summary yet.'}\n\n"
        "Important structured memory JSON:\n"
        f"{memory_json}\n\n"
        "Use this memory as durable context from earlier in the same chat. It may contain "
        "diagnosis reports, product cards, image metadata, and tool calls that no longer appear "
        "in the raw recent-message window. Do not expose this block verbatim to the user."
    )
    return [{"role": "system", "content": content}]


async def _load_session_messages(db: AsyncSession, session_id: str) -> list[ChatMessage]:
    result = await db.execute(
        select(ChatMessage).where(ChatMessage.session_id == session_id).order_by(ChatMessage.created_at.asc())
    )
    return list(result.scalars().all())


def _parse_json_object(raw: str) -> dict[str, Any]:
    text = (raw or "").strip()
    fence_match = _JSON_FENCE_RE.match(text)
    if fence_match:
        text = fence_match.group(1).strip()
    if text.lower().startswith("json"):
        text = text[4:].strip()
    data = json.loads(text)
    if not isinstance(data, dict):
        raise ValueError("Memory update response was not a JSON object.")
    return data


def _extract_structured_from_messages(messages: list[ChatMessage]) -> dict[str, list[str]]:
    memory: dict[str, list[str]] = {key: [] for key in MEMORY_KEYS}
    for message in messages:
        timestamp = _iso(message.created_at)
        text = _clean_message_content(message.content).strip()

        if message.role == "user" and text and text != "[Plant photo sent for diagnosis]":
            _append_unique(memory, "conversation_facts", f"At {timestamp}, user said: {_clip(text, 300)}")
        elif message.role == "assistant" and text:
            _append_unique(memory, "conversation_facts", f"At {timestamp}, assistant answered: {_clip(text, 300)}")

        if message.image_url:
            _append_unique(memory, "images", f"At {timestamp}, user uploaded image {message.image_url}; note={_clip(text, 240)}")

        diagnosis = _diagnosis_fact(message.diagnosis_report)
        if diagnosis:
            _append_unique(memory, "diagnoses", f"At {timestamp}, {diagnosis}")
            _append_unique(memory, "safety_notes", "Diagnosis/treatment advice is informational; confirm dosage, label, and waiting period.")

        if isinstance(message.products, list):
            for product in message.products[:8]:
                fact = _product_fact(product)
                if fact:
                    _append_unique(memory, "products_shown", f"At {timestamp}, product card shown: {fact}")
            if message.products:
                _append_unique(memory, "safety_notes", "Previously shown product cards are real catalog data; do not invent missing products/prices.")

        if isinstance(message.tool_calls, list):
            for tool_call in message.tool_calls:
                fact = _tool_call_fact(tool_call)
                if fact:
                    _append_unique(memory, "tool_calls", f"At {timestamp}, {fact}")

    return memory


def _fallback_memory_update(session: ChatSession, messages: list[ChatMessage]) -> tuple[str, dict[str, list[str]]]:
    previous_summary = (session.memory_summary or "").strip()
    compacted_messages = "\n\n".join(
        format_message_for_llm(message, max_chars=MAX_COMPACTION_MESSAGE_CHARS) for message in messages
    )
    next_summary = _limit_summary(
        "\n\n".join(
            part
            for part in (
                previous_summary,
                "Additional older messages compacted deterministically:\n" + compacted_messages,
            )
            if part
        )
    )
    structured = _merge_structured_memory(session.structured_memory, _extract_structured_from_messages(messages))
    return next_summary, structured


async def _summarize_memory_with_llm(
    session: ChatSession,
    messages: list[ChatMessage],
) -> tuple[str, dict[str, list[str]]]:
    existing_structured = _normalise_structured_memory(session.structured_memory)
    new_structured = _extract_structured_from_messages(messages)
    compacted_messages = "\n\n".join(
        format_message_for_llm(message, max_chars=MAX_COMPACTION_MESSAGE_CHARS) for message in messages
    )
    raw = await chat_completion(
        [
            {
                "role": "system",
                "content": (
                    "You maintain compact long-term memory for one AGROSI agriculture chatbot session. "
                    "Merge existing memory with the newly compacted messages. Preserve durable facts, "
                    "diagnosis details, real product cards, image references, tool calls, user context, "
                    "open questions, and safety constraints. Remove duplicate facts and stale filler. "
                    "Return only JSON matching the schema."
                ),
            },
            {
                "role": "user",
                "content": (
                    "Existing session summary:\n"
                    f"{session.memory_summary or ''}\n\n"
                    "Existing structured memory JSON:\n"
                    f"{json.dumps(existing_structured, ensure_ascii=False, indent=2)}\n\n"
                    "Deterministically extracted facts from new messages:\n"
                    f"{json.dumps(new_structured, ensure_ascii=False, indent=2)}\n\n"
                    "New older messages to incorporate:\n"
                    f"{compacted_messages}"
                ),
            },
        ],
        model=CHAT_MEMORY_MODEL,
        response_format=session_memory_format,
        temperature=0.1,
        timeout=45.0,
    )
    payload = _parse_json_object(raw)
    summary = _limit_summary(str(payload.get("session_summary") or session.memory_summary or ""))
    structured = _merge_structured_memory(session.structured_memory, payload.get("structured_memory"), new_structured)
    return summary, structured


async def compact_session_memory_if_needed(
    db: AsyncSession,
    session_id: str,
    raw_window: int,
) -> None:
    session = await db.get(ChatSession, session_id)
    if not session:
        return

    raw_window = max(1, raw_window)
    messages = await _load_session_messages(db, session_id)
    compact_until = max(0, len(messages) - raw_window)
    already_compacted = max(0, min(session.memory_message_count or 0, compact_until))
    if compact_until <= already_compacted:
        return

    messages_to_compact = messages[already_compacted:compact_until]
    if not messages_to_compact:
        return

    try:
        summary, structured = await _summarize_memory_with_llm(session, messages_to_compact)
    except Exception as exc:  # noqa: BLE001 - memory compaction must not break a chat turn
        print(f"Chat memory compaction used deterministic fallback: {exc}")
        summary, structured = _fallback_memory_update(session, messages_to_compact)

    session.memory_summary = summary
    session.structured_memory = structured
    session.memory_message_count = compact_until
    session.memory_updated_at = utc_now()
    await db.commit()


async def build_llm_context_messages(
    db: AsyncSession,
    session_id: str,
    raw_window: int,
) -> list[dict[str, str]]:
    await compact_session_memory_if_needed(db, session_id, raw_window)
    session = await db.get(ChatSession, session_id)
    if not session:
        return []

    messages = await _load_session_messages(db, session_id)
    recent_messages = messages[-max(1, raw_window) :]
    return build_session_memory_context(session) + build_recent_history(recent_messages)
