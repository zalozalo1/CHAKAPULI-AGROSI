from sqlalchemy import exists, select
from sqlalchemy.ext.asyncio import AsyncSession

from models.chat import ChatMessage, ChatSession, utc_now
from services.chat_memory import format_message_for_llm


async def create_chat_session(db: AsyncSession, user_id: str, agent_type: str) -> ChatSession:
    now = utc_now()
    session = ChatSession(user_id=user_id, agent_type=agent_type, created_at=now, updated_at=now)
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return session


async def get_latest_empty_session(db: AsyncSession, user_id: str, agent_type: str) -> ChatSession | None:
    result = await db.execute(
        select(ChatSession)
        .where(
            ChatSession.user_id == user_id,
            ChatSession.agent_type == agent_type,
            ~exists().where(ChatMessage.session_id == ChatSession.id),
        )
        .order_by(ChatSession.updated_at.desc())
        .limit(1)
    )
    return result.scalar_one_or_none()


async def get_or_create_empty_session(db: AsyncSession, user_id: str, agent_type: str) -> ChatSession:
    existing = await get_latest_empty_session(db, user_id, agent_type)
    if existing:
        return existing
    return await create_chat_session(db, user_id=user_id, agent_type=agent_type)


async def get_sessions_for_user(db: AsyncSession, user_id: str) -> list[ChatSession]:
    result = await db.execute(
        select(ChatSession).where(ChatSession.user_id == user_id).order_by(ChatSession.updated_at.desc())
    )
    return list(result.scalars().all())


async def get_chat_session(db: AsyncSession, session_id: str, user_id: str) -> ChatSession | None:
    """Fetches a single session, scoped to its owner so users can't touch each other's chats."""
    result = await db.execute(
        select(ChatSession).where(ChatSession.id == session_id, ChatSession.user_id == user_id)
    )
    return result.scalar_one_or_none()


async def delete_chat_session(db: AsyncSession, session: ChatSession) -> None:
    await db.delete(session)
    await db.commit()


async def add_message_to_session(
    db: AsyncSession,
    session_id: str,
    role: str,
    content: str,
    message_type: str = "text",
    image_url: str | None = None,
    image_public_id: str | None = None,
    diagnosis_report: dict | None = None,
    products: list | None = None,
    tool_calls: list | None = None,
) -> ChatMessage:
    now = utc_now()
    message = ChatMessage(
        session_id=session_id,
        role=role,
        content=content,
        message_type=message_type,
        image_url=image_url,
        image_public_id=image_public_id,
        diagnosis_report=diagnosis_report,
        products=products,
        tool_calls=tool_calls,
        created_at=now,
    )
    db.add(message)
    session = await db.get(ChatSession, session_id)
    if session:
        session.updated_at = now
    await db.commit()
    await db.refresh(message)
    return message


async def list_session_messages(db: AsyncSession, session_id: str) -> list[ChatMessage]:
    """Returns the full ChatMessage ORM rows for a session (used by the history endpoint)."""
    result = await db.execute(
        select(ChatMessage).where(ChatMessage.session_id == session_id).order_by(ChatMessage.created_at.asc())
    )
    return list(result.scalars().all())


async def get_session_history(
    db: AsyncSession, session_id: str, limit: int | None = None
) -> list[dict[str, str]]:
    """
    Returns the conversation as a role/content list for the LLM payload.

    When `limit` is set we keep only the most recent `limit` messages (the tail), so a long
    conversation doesn't grow unbounded and blow past the model's context window. The full
    history is still in the DB and is served untrimmed to the UI via list_session_messages.
    """
    messages = await list_session_messages(db, session_id)
    if limit is not None and limit > 0 and len(messages) > limit:
        messages = messages[-limit:]

    return [
        {
            "role": message.role,
            "content": format_message_for_llm(message),
        }
        for message in messages
    ]
