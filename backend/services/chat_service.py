import os
import asyncio

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from agents.executor import run_agent_loop
from config.config import CHAT_HISTORY_WINDOW, MAIN_AGENT, PLANT_SPECIALIST_AGENT, REGION_AGENT, SESSION_TITLE_MODEL
from database.crud import add_message_to_session
from models.farm import Land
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

    context: dict = {"name": user.name}
    if profile:
        if profile.experience_years is not None:
            context["experience_years"] = profile.experience_years
        if profile.primary_activity:
            context["primary_activity"] = profile.primary_activity
        context["preferred_language"] = profile.preferred_language
    if lands:
        regions = sorted({land.region_name for land in lands if land.region_name})
        if regions:
            context["regions"] = regions
        context["lands"] = [
            {"name": land.name, "region": land.region_name, "area_hectares": land.area_hectares}
            for land in lands
        ]

    # Drop the bare {"name": ...} case so callers can treat "no context" as falsy.
    return context if len(context) > 1 else None


def _inject_user_context(system_prompt: str, user_data: dict | None) -> str:
    if not user_data:
        return system_prompt
    return (
        f"{system_prompt}\n\n--- USER CONTEXT ---\n"
        f"User Profile Data: {user_data}\n"
        f"Tailor your advice precisely to this user's specific context."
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
