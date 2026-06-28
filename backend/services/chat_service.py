import os
import asyncio
import json
from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from agents.executor import run_agent_loop
from config.config import (
    CHAT_HISTORY_WINDOW,
    LOCAL_TIMEZONE,
    MAIN_AGENT,
    PLANT_SPECIALIST_AGENT,
    REGION_AGENT,
    SESSION_TITLE_MODEL,
)
from database.crud import add_message_to_session
from models.farm import Harvest, Land
from models.chat import ChatMessage, ChatSession
from models.user import User, UserProfile
from services.chat_memory import build_llm_context_messages
from services.language import detect_language, language_name
from services.llm import chat_completion

"""
UNIVERSAL CHAT SERVICE MODULE
What it does: Orchestrates conversational flows for ANY agent (Main, Specialist, Region).
Why we did it this way: Instead of duplicating database/LLM logic for every feature, this acts
as a dynamic router. The frontend passes an `agent_type` string (e.g., "plant_specialist") and
this service maps it to the correct `.md` system prompt and `config.py` LLM model.

It exposes:
  - AGENT_CONFIGS / load_system_prompt : the agent registry, reused by the API router.
  - build_user_context                 : pulls the user's profile + lands for personalization.
  - prepare_chat_turn                   : persists the user message and builds the LLM payload.
  - universal_agent_chat               : non-streaming convenience wrapper (used by tests).
The streaming chat endpoint reuses prepare_chat_turn directly with the executor's
stream_agent_loop.
"""

# Map agent types to their models and prompt files.
AGENT_CONFIGS = {
    "main_agent": {"model": MAIN_AGENT, "file": "main.agent.md"},
    "plant_specialist": {"model": PLANT_SPECIALIST_AGENT, "file": "plantSpecialist.agent.md"},
    "region_agent": {"model": REGION_AGENT, "file": "regions.agent.md"},
}
PROMPTS_DIR = os.path.join(os.path.dirname(__file__), "..", "agents", "prompts")

# Appended to every agent's system prompt so the model treats the message history below it as
# memory. The agent prompts mandate a strict JSON output shape, which can make a model read each
# turn in isolation — this makes the "remember what was already said" expectation explicit and
# scopes the JSON rule to the agent's own reply only.
_MEMORY_DIRECTIVE = (
    "\n\n--- CONVERSATION MEMORY ---\n"
    "The payload after this system prompt may include a compact session memory block followed by "
    "the most recent raw messages. Treat BOTH as your ongoing conversation with THIS user: refer "
    "back to what the user already told you (their name, crops, region, diagnoses, product cards, "
    "images, and earlier questions) and stay consistent with your previous answers. Do not ask "
    "user has already given. If there are already earlier messages in this conversation, do NOT "
    "open your reply with a greeting (e.g. 'გამარჯობა', 'მოგესალმებით', 'მოგესალმებით, ბატონო ...') "
    "— greet only on the very first turn and otherwise continue the conversation naturally. "
    "The JSON output requirement applies ONLY to your own current reply — "
    "never to how you read the prior conversation or memory block."
)

_RESPONSE_FORMAT_DIRECTIVE = (
    "\n\n--- DISPLAY FORMAT ---\n"
    "Inside the final `content` text, use simple Markdown for readability: short headings, "
    "bullet lists, numbered steps when useful, and **bold** for important crop names, diseases, "
    "dosage cautions, or product names. Never output HTML/XML tags such as <b>, <p>, <br>, "
    "or custom tags. Do not wrap the answer in code fences."
)


def _language_directive(language: str) -> str:
    """
    Tells the model which language to answer in, based on the user's latest message. Placed last
    in the system prompt so it overrides the agent files' historical 'always Georgian' rule.
    """
    name = language_name(language)
    return (
        "\n\n--- RESPONSE LANGUAGE ---\n"
        f"The user's latest message is written in {name}. Write your ENTIRE user-facing answer "
        f"in {name}. Reply in English when the user writes in English and in Georgian when they "
        "write in Georgian — match their language on every turn and never mix two languages in "
        "one reply or translate their question back to them. This rule OVERRIDES any earlier "
        "instruction to always answer in Georgian. The JSON action schema and its keys stay in "
        "English as usual; only the user-facing string values follow this language."
    )


def load_system_prompt(agent_type: str) -> str:
    config = AGENT_CONFIGS.get(agent_type)
    if not config:
        raise ValueError(f"Invalid agent type: {agent_type}")

    with open(os.path.join(PROMPTS_DIR, config["file"]), "r", encoding="utf-8") as file:
        return file.read()


def _local_now() -> tuple[datetime, str]:
    try:
        tz = ZoneInfo(LOCAL_TIMEZONE)
        return datetime.now(tz), LOCAL_TIMEZONE
    except ZoneInfoNotFoundError:
        return datetime.now(timezone.utc), "UTC"


def _current_context() -> dict:
    now, timezone_name = _local_now()
    return {
        "timezone": timezone_name,
        "local_datetime": now.isoformat(timespec="seconds"),
        "local_date": now.date().isoformat(),
        "local_time": now.strftime("%H:%M"),
        "weekday": now.strftime("%A"),
        "current_year": now.year,
        "note": "This is the authoritative current date/time for words like today, tomorrow, this week, and this season.",
    }


def _date_iso(value) -> str | None:
    if not value:
        return None
    try:
        return value.isoformat()
    except AttributeError:
        return str(value)


def _rounded(value: float | None, digits: int = 4) -> float | None:
    if value is None:
        return None
    return round(float(value), digits)


def _compact_text(value: str | None, limit: int = 300) -> str | None:
    text = (value or "").strip()
    if not text:
        return None
    if len(text) <= limit:
        return text
    return text[: limit - 3].rstrip() + "..."


def _harvest_context(harvest: Harvest, land_lookup: dict[str, Land]) -> dict:
    land = land_lookup.get(harvest.land_id)
    item = {
        "crop_name": harvest.crop_name,
        "crop_name_ka": harvest.crop_name_ka,
        "land_name": land.name if land else None,
        "year": harvest.year,
        "status": harvest.status,
        "area_hectares": _rounded(harvest.area_hectares, 3),
        "planted_date": _date_iso(harvest.planted_date),
        "expected_harvest_date": _date_iso(harvest.expected_harvest_date),
        "expected_yield": harvest.expected_yield,
        "actual_yield": harvest.actual_yield,
        "notes": _compact_text(harvest.notes),
    }
    return {key: value for key, value in item.items() if value not in (None, "", [])}


def _land_context(land: Land, harvests: list[Harvest], current_year: int) -> dict:
    active_crops = [
        harvest
        for harvest in harvests
        if harvest.land_id == land.id
        and (harvest.status in {"planned", "growing"} or harvest.year >= current_year)
    ]
    item = {
        "name": land.name,
        "region": land.region_name,
        "area_hectares": _rounded(land.area_hectares, 3),
        "latitude": _rounded(land.latitude, 6),
        "longitude": _rounded(land.longitude, 6),
        "cadastral_code": land.cadastral_code,
        "source": land.source,
        "notes": _compact_text(land.notes),
        "has_boundary": bool(land.boundary),
    }
    if active_crops:
        item["current_crops"] = [
            {
                "crop_name": harvest.crop_name,
                "crop_name_ka": harvest.crop_name_ka,
                "year": harvest.year,
                "status": harvest.status,
                "planted_date": _date_iso(harvest.planted_date),
                "expected_harvest_date": _date_iso(harvest.expected_harvest_date),
            }
            for harvest in active_crops[:8]
        ]
    return {key: value for key, value in item.items() if value not in (None, "", [])}


async def build_user_context(db: AsyncSession, user: User) -> dict | None:
    """
    Assembles the personalization context the agents expect. Region/soil are NOT on the user
    profile in this schema — region comes from the user's registered Lands — so we stitch the
    profile and lands together here.
    """
    profile = (
        await db.execute(select(UserProfile).where(UserProfile.user_id == user.id))
    ).scalar_one_or_none()
    lands = list(
        (await db.execute(select(Land).where(Land.user_id == user.id))).scalars().all()
    )
    harvests = list(
        (
            await db.execute(
                select(Harvest)
                .where(Harvest.user_id == user.id)
                .order_by(Harvest.year.desc(), Harvest.created_at.desc())
            )
        )
        .scalars()
        .all()
    )

    current = _current_context()
    current_year = current["current_year"]
    land_lookup = {land.id: land for land in lands}
    context: dict = {
        "current": current,
        "user": {"name": user.name},
        "land_lookup_instruction": (
            "For live/current weather, rain, wind, irrigation, spraying, heat, or frost advice, "
            "use the weather action with the land latitude/longitude from this context when available. "
            "For soil, pH, texture, recent rainfall history, recent moisture, climate stress, or crop "
            "suitability on a specific land, use the environment action with land latitude/longitude. "
            "Do not infer today's weather from regional averages."
        ),
    }
    if profile:
        if profile.experience_years is not None:
            context["user"]["experience_years"] = profile.experience_years
        if profile.primary_activity:
            context["user"]["primary_activity"] = profile.primary_activity
        context["user"]["preferred_language"] = profile.preferred_language
    if lands:
        regions = sorted({land.region_name for land in lands if land.region_name})
        if regions:
            context["regions"] = regions
        context["lands"] = [
            _land_context(land, harvests, current_year)
            for land in lands
        ]
    if harvests:
        active_harvests = [
            harvest
            for harvest in harvests
            if harvest.status in {"planned", "growing"} or harvest.year >= current_year
        ]
        ordered_harvests: list[Harvest] = []
        seen: set[str] = set()
        for harvest in active_harvests + harvests:
            if harvest.id in seen:
                continue
            seen.add(harvest.id)
            ordered_harvests.append(harvest)
            if len(ordered_harvests) >= 35:
                break
        context["harvests"] = [
            _harvest_context(harvest, land_lookup) for harvest in ordered_harvests
        ]

    # Always return current context so date/time-sensitive questions are grounded.
    return context


def _inject_user_context(system_prompt: str, user_data: dict | None) -> str:
    if not user_data:
        return system_prompt
    payload = json.dumps(user_data, ensure_ascii=False, indent=2, default=str)
    return (
        f"{system_prompt}\n\n--- USER CONTEXT ---\n"
        f"{payload}\n\n"
        "Tailor your advice precisely to this user's current date/time, lands, coordinates, "
        "regions, crops, planting dates, harvest dates, and notes. Use the land latitude and "
        "longitude when requesting live weather or land environment data."
    )


def _clean_session_title(value: str) -> str:
    title = " ".join((value or "").strip().strip("\"'`").split())
    title = title.rstrip(".!?:;,-")
    return title[:80].strip()


def _fallback_session_title(user_text: str) -> str:
    text = user_text.replace("[Plant photo sent for diagnosis]", "").strip()
    if not text:
        return "Plant Diagnosis"
    return _clean_session_title(text)[:60] or "New chat"


async def maybe_generate_session_title(db: AsyncSession, session_id: str) -> None:
    session = (
        await db.execute(select(ChatSession).where(ChatSession.id == session_id))
    ).scalar_one_or_none()
    if not session or session.title:
        return

    messages = list(
        (
            await db.execute(
                select(ChatMessage)
                .where(ChatMessage.session_id == session_id)
                .order_by(ChatMessage.created_at.asc())
                .limit(3)
            )
        )
        .scalars()
        .all()
    )
    if len(messages) != 2 or messages[0].role != "user" or messages[1].role != "assistant":
        return

    user_text = messages[0].content[:1200]
    assistant_text = messages[1].content[:1200]
    fallback = _fallback_session_title(user_text)
    try:
        raw_title = await chat_completion(
            [
                {
                    "role": "system",
                    "content": (
                        "Generate one concise chat history title.\n"
                        "Rules:\n"
                        "- Use the same language as the user's message when clear.\n"
                        "- 3 to 6 words.\n"
                        "- No quotes, emojis, markdown, or final punctuation.\n"
                        "- Return only the title."
                    ),
                },
                {
                    "role": "user",
                    "content": f"User message:\n{user_text}\n\nAssistant response:\n{assistant_text}",
                },
            ],
            model=SESSION_TITLE_MODEL,
            temperature=0.2,
            timeout=12.0,
        )
        title = _clean_session_title(raw_title) or fallback
    except Exception as exc:  # noqa: BLE001 - title generation must not break chat
        print(f"Chat title generation skipped: {exc}")
        title = fallback

    session.title = title
    await db.commit()


async def prepare_chat_turn(
    db: AsyncSession,
    session_id: str,
    agent_type: str,
    user_message: str,
    user_data: dict | None = None,
) -> tuple[list[dict], str]:
    """
    Persists the incoming user message and assembles the full LLM payload
    (system prompt + injected context + conversation history).

    Returns (messages, model) ready to feed to the executor.
    """
    if agent_type not in AGENT_CONFIGS:
        raise ValueError(f"Unsupported agent type: {agent_type}. Must be one of {list(AGENT_CONFIGS.keys())}")

    await add_message_to_session(db, session_id, role="user", content=user_message)
    conversation_history = await build_llm_context_messages(db, session_id, raw_window=CHAT_HISTORY_WINDOW)
    if user_data is None:
        user_data = {"current": _current_context()}
    elif "current" not in user_data:
        user_data = {"current": _current_context(), **user_data}

    system_prompt = await asyncio.to_thread(load_system_prompt, agent_type)
    system_prompt = _inject_user_context(system_prompt, user_data)
    system_prompt += _MEMORY_DIRECTIVE
    system_prompt += _RESPONSE_FORMAT_DIRECTIVE
    system_prompt += _language_directive(detect_language(user_message))

    messages = [{"role": "system", "content": system_prompt}] + conversation_history
    return messages, AGENT_CONFIGS[agent_type]["model"]


async def universal_agent_chat(
    db: AsyncSession,
    session_id: str,
    agent_type: str,
    user_message: str,
    user_data: dict | None = None,
) -> str:
    """Non-streaming chat: runs a full turn and returns the final answer. Used by tests."""
    print(f"🤖 Routing chat dynamically to: [{agent_type.upper()}]...")
    messages, model = await prepare_chat_turn(db, session_id, agent_type, user_message, user_data)
    response_text = await run_agent_loop(messages=messages, model=model)
    await add_message_to_session(db, session_id, role="assistant", content=response_text)
    await maybe_generate_session_title(db, session_id)
    return response_text
