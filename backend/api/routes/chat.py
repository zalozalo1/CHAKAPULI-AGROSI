"""
AGROSI Chat API
Exposes the AI assistant to the mobile app:

  POST   /chat/sessions                      Create a chat session (agent_type defaults to main)
  GET    /chat/sessions                      List the current user's sessions
  GET    /chat/sessions/{id}/messages        Full message history for a session
  POST   /chat/sessions/{id}/messages        Send a message; streams the reply via SSE
  DELETE /chat/sessions/{id}                  Delete a session and its messages
  POST   /chat/diagnose                       Upload a plant photo; returns a structured report
                                              and a (new or existing) plant_specialist session

The send-message endpoint returns text/event-stream with three event types:
  event: status  data: {"kind": "web_search"|"query"|"weather"|"environment", "detail": "..."}
  event: token   data: {"text": "<delta>"}
  event: done    data: {"session_id": "..."}
  event: error   data: {"detail": "..."}
"""

import json
import os
import tempfile
import asyncio
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from agents.executor import PRODUCT_CAROUSEL_MARKER, coerce_visible_answer, stream_agent_loop
from core.dependencies import get_current_user
from crud import (
    add_message_to_session,
    create_chat_session,
    delete_chat_session,
    get_chat_session,
    get_or_create_empty_session,
    get_sessions_for_user,
    list_session_messages,
)
from database.database import get_db
from models.user import User
from schemas.chat import (
    ChatMessagePublic,
    ChatSessionPublic,
    CreateSessionRequest,
    DiagnosisResponse,
    SendMessageRequest,
)
from services.chat_service import build_user_context, maybe_generate_session_title, prepare_chat_turn
from services.language import detect_language
from services.cloudinary_service import (
    CloudinaryConfigError,
    CloudinaryUploadError,
    destroy_chat_image,
    upload_chat_image,
)
from services.plant_service import analyze_plant_image
from crud.content import SAFETY_DISCLAIMER
from services.product_search import find_products_for_diagnosis

router = APIRouter(prefix="/chat", tags=["chat"])

# Appended to answers about non-plant images so the user knows AGROSI's focus is agriculture.
# Picked to match the language of the answer itself (see _agronomy_specialty_note).
AGRONOMY_SPECIALTY_NOTE = {
    "ka": (
        "ℹ️ გაითვალისწინე: მე AGROSI-ს ასისტენტი ვარ და სპეციალიზებული ვარ აგრონომიასა და სოფლის "
        "მეურნეობაში — არასასოფლო-სამეურნეო თემებზე ჩემი დახმარება შესაძლოა შეზღუდული იყოს."
    ),
    "en": (
        "ℹ️ Note: I'm the AGROSI assistant, specialized in agronomy and agriculture — my help "
        "with non-agricultural topics may be limited."
    ),
}


def _agronomy_specialty_note(answer: str) -> str:
    return AGRONOMY_SPECIALTY_NOTE[detect_language(answer)]

MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB upload cap.
_IMAGE_SUFFIXES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/heic": ".heic",
}


@dataclass
class DiagnosisRunResult:
    session_id: str
    image_url: str
    report: dict[str, Any]
    products: list[dict[str, Any]]
    diagnosis_message: str


def _sse(event: str, data: dict) -> str:
    """Formats a Server-Sent Event frame. ensure_ascii=False keeps Georgian text intact."""
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _tool_audit_record(data: Any) -> dict[str, Any] | None:
    if not isinstance(data, dict):
        return None
    return {**data, "created_at": datetime.now(timezone.utc).isoformat()}


async def _require_session(db: AsyncSession, session_id: str, user: User):
    session = await get_chat_session(db, session_id, user.id)
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")
    return session


def _chunk_text(text: str, size: int = 4):
    words = text.split(" ")
    for i in range(0, len(words), size):
        chunk = " ".join(words[i : i + size])
        if i + size < len(words):
            chunk += " "
        if chunk:
            yield chunk


def _safe_chat_fallback(user_message: str) -> str:
    if detect_language(user_message) == "en":
        return (
            "I need one more detail to answer precisely: which crop or land are we discussing, "
            "and what symptom or task are you planning? If you are using a product, follow its "
            "label for dose, interval, and waiting period."
        )
    return (
        "ზუსტი პასუხისთვის ერთი დეტალი დამიზუსტეთ: რომელ კულტურაზე ან ნაკვეთზე ვსაუბრობთ "
        "და რა სიმპტომს ან სამუშაოს გეგმავთ? თუ პრეპარატს იყენებთ, დოზა, ინტერვალი და "
        "ლოდინის პერიოდი აუცილებლად შეამოწმეთ ეტიკეტზე."
    )


@router.post("/sessions", response_model=ChatSessionPublic, status_code=status.HTTP_201_CREATED)
async def create_session(
    payload: CreateSessionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ChatSessionPublic:
    session = await get_or_create_empty_session(db, user_id=current_user.id, agent_type=payload.agent_type)
    return ChatSessionPublic.model_validate(session)


@router.get("/sessions", response_model=list[ChatSessionPublic])
async def list_sessions(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ChatSessionPublic]:
    sessions = await get_sessions_for_user(db, current_user.id)
    return [ChatSessionPublic.model_validate(s) for s in sessions]


@router.get("/sessions/{session_id}/messages", response_model=list[ChatMessagePublic])
async def get_history(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ChatMessagePublic]:
    await _require_session(db, session_id, current_user)
    messages = await list_session_messages(db, session_id)
    public_messages: list[ChatMessagePublic] = []
    for message in messages:
        public_message = ChatMessagePublic.model_validate(message)
        if public_message.role == "assistant":
            public_message.content = coerce_visible_answer(public_message.content)
        public_messages.append(public_message)
    return public_messages


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    session = await _require_session(db, session_id, current_user)
    image_public_ids = {
        message.image_public_id
        for message in await list_session_messages(db, session_id)
        if message.image_public_id
    }
    await delete_chat_session(db, session)
    for public_id in image_public_ids:
        await destroy_chat_image(public_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/sessions/{session_id}/messages")
async def send_message(
    session_id: str,
    payload: SendMessageRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> StreamingResponse:
    session = await _require_session(db, session_id, current_user)

    async def event_stream():
        try:
            products: list[dict[str, Any]] = []
            tool_calls: list[dict[str, Any]] = []
            yield _sse("status", {"kind": "preparing_context", "detail": "loading_profile_and_history"})
            user_context = await build_user_context(db, current_user)
            messages, model = await prepare_chat_turn(
                db, session_id, session.agent_type, payload.message, user_context
            )
            async for kind, data in stream_agent_loop(messages, model):
                if kind == "status":
                    yield _sse("status", data)
                elif kind == "products":
                    products = data if isinstance(data, list) else []
                    yield _sse("products", {"products": products})
                elif kind == "tool_call":
                    record = _tool_audit_record(data)
                    if record:
                        tool_calls.append(record)
                elif kind == "token":
                    yield _sse("token", {"text": data})
                elif kind == "final":
                    final_text = coerce_visible_answer(data).strip()
                    if not final_text:
                        final_text = _safe_chat_fallback(payload.message)
                        yield _sse("token", {"text": final_text})
                    await add_message_to_session(
                        db,
                        session_id,
                        role="assistant",
                        content=final_text,
                        products=products or None,
                        tool_calls=tool_calls or None,
                    )
                    await maybe_generate_session_title(db, session_id)
                    yield _sse("done", {"session_id": session_id})
        except Exception as exc:  # noqa: BLE001 - report errors over the stream, not as a 500
            yield _sse("error", {"detail": str(exc)})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",  # disable proxy buffering so tokens flush immediately
        },
    )


def _format_report_text(report: dict, include_product_marker: bool = False) -> str:
    """Renders a PlantHealthReport dict into the full-width assistant message."""
    if report.get("overall_status") == "NOT_A_PLANT_IMAGE":
        # Not a plant: non_plant_reason now carries a real answer to the user's question about
        # the image. Show it, then add the agriculture-specialty note in the same language.
        answer = (report.get("non_plant_reason") or "").strip() or (
            "ამ სურათზე მცენარეს ან სასოფლო-სამეურნეო ობიექტს ვერ ვამჩნევ, თუმცა სიამოვნებით დაგეხმარები."
        )
        return f"{answer}\n\n{_agronomy_specialty_note(answer)}"

    lines: list[str] = []
    plant_name = report.get("plant_name")
    if plant_name:
        lines.append(f"🌱 {plant_name}")
    if plant_name and lines:
        lines[-1] = f"### {plant_name}"
    status_text = report.get("overall_status")
    if status_text:
        lines.append(f"მდგომარეობა: {status_text}")
    for condition in report.get("top_conditions", []) or []:
        name = condition.get("condition_name", "")
        prob = condition.get("probability_match")
        header = f"• {name}" + (f" ({prob:.0%})" if isinstance(prob, (int, float)) else "")
        header = f"**{name}**" + (f" ({prob:.0%})" if isinstance(prob, (int, float)) else "")
        lines.append(header)
        description = condition.get("description")
        if description:
            lines.append(f"  {description}")
        protocol = condition.get("intervention_protocol") or {}
        for title, items in [
            ("Prevention", protocol.get("prevention") or []),
            ("Biological", protocol.get("biological") or []),
            ("Chemical", protocol.get("chemical") or []),
        ]:
            if not items:
                continue
            lines.append(f"**{title}:**")
            for item in items:
                lines.append(f"- {item}")
    return "\n".join(lines) if lines else "დიაგნოზი მომზადდა."


async def _run_diagnosis(
    image: UploadFile,
    session_id: str | None,
    message: str | None,
    current_user: User,
    db: AsyncSession,
    use_kindwise: bool = False,
    include_product_marker: bool = False,
) -> DiagnosisRunResult:
    content_type = (image.content_type or "").lower()
    if not content_type.startswith("image/"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file must be an image.")

    contents = await image.read()
    if not contents:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded image is empty.")
    if len(contents) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Image is too large (max 10 MB).",
        )

    if session_id:
        session = await _require_session(db, session_id, current_user)
        created_session = False
    else:
        session = await create_chat_session(db, user_id=current_user.id, agent_type="plant_specialist")
        created_session = True

    suffix = _IMAGE_SUFFIXES.get(content_type, ".jpg")
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    upload_result = None
    diagnosis_text = message.strip() if message and message.strip() else None
    try:
        tmp.write(contents)
        tmp.close()
        try:
            upload_result = await upload_chat_image(tmp.name, current_user.id, session.id)
        except CloudinaryConfigError as exc:
            if created_session:
                await delete_chat_session(db, session)
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc)) from exc
        except CloudinaryUploadError as exc:
            if created_session:
                await delete_chat_session(db, session)
            raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
        except Exception as exc:  # noqa: BLE001
            if created_session:
                await delete_chat_session(db, session)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Image upload failed. Please try again.",
            ) from exc

        user_context = await build_user_context(db, current_user)
        try:
            report = await analyze_plant_image(
                tmp.name,
                force_fallback=not use_kindwise,
                user_data=user_context,
                diagnosis_text=diagnosis_text,
            )
        except Exception as exc:  # noqa: BLE001
            await destroy_chat_image(upload_result.public_id)
            if created_session:
                await delete_chat_session(db, session)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Plant diagnosis failed. Please try again with a clearer photo.",
            ) from exc
    finally:
        try:
            os.unlink(tmp.name)
        except OSError:
            pass

    if not report:
        if upload_result:
            await destroy_chat_image(upload_result.public_id)
        if created_session:
            await delete_chat_session(db, session)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Plant diagnosis failed. Please try again with a clearer photo.",
        )

    products = await find_products_for_diagnosis(db, report)
    products_payload = [p.model_dump() for p in products] if products else []
    diagnosis_tool_calls = [
        _tool_audit_record(
            {
                "tool": "plant_diagnosis",
                "action": "diagnose",
                "status": "ok",
                "detail": "kindwise" if use_kindwise else "fallback_vision",
                "result_preview": (
                    f"plant={report.get('plant_name') or 'unknown'}; "
                    f"status={report.get('overall_status') or 'unknown'}; "
                    f"conditions={len(report.get('top_conditions') or [])}"
                ),
            }
        ),
        _tool_audit_record(
            {
                "tool": "product_search",
                "action": "diagnosis_product_match",
                "status": "ok",
                "query": "diagnosis_report",
                "products_count": len(products_payload),
                "result_preview": ", ".join(
                    str(product.get("name") or "Unknown") for product in products_payload[:5]
                ),
            }
        ),
    ]
    diagnosis_tool_calls = [record for record in diagnosis_tool_calls if record]

    user_content = "[Plant photo sent for diagnosis]"
    if diagnosis_text:
        user_content = f"{user_content}\n{diagnosis_text}"
    await add_message_to_session(
        db,
        session.id,
        role="user",
        content=user_content,
        message_type="image",
        image_url=upload_result.secure_url,
        image_public_id=upload_result.public_id,
    )

    diagnosis_message = _format_report_text(report)
    if include_product_marker and products_payload:
        diagnosis_message += f"\n\n### Recommended products\n{PRODUCT_CAROUSEL_MARKER}\n{SAFETY_DISCLAIMER}"
    fallback_products_text = report.get("product_recommendation_text")
    if fallback_products_text:
        diagnosis_message += f"\n\n{fallback_products_text}"

    await add_message_to_session(
        db,
        session.id,
        role="assistant",
        content=diagnosis_message,
        message_type="diagnosis",
        diagnosis_report=report,
        products=products_payload or None,
        tool_calls=diagnosis_tool_calls or None,
    )
    await maybe_generate_session_title(db, session.id)

    return DiagnosisRunResult(
        session_id=session.id,
        image_url=upload_result.secure_url,
        report=report,
        products=products_payload,
        diagnosis_message=diagnosis_message,
    )


@router.post("/diagnose", response_model=DiagnosisResponse)
async def diagnose(
    image: UploadFile = File(...),
    session_id: str | None = Form(default=None),
    message: str | None = Form(default=None),
    use_kindwise: bool = Form(default=False),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DiagnosisResponse:
    result = await _run_diagnosis(
        image,
        session_id,
        message,
        current_user,
        db,
        use_kindwise=use_kindwise,
        include_product_marker=False,
    )
    return DiagnosisResponse(
        session_id=result.session_id,
        image_url=result.image_url,
        report=result.report,
        products=result.products,
    )


@router.post("/diagnose/stream")
async def diagnose_stream(
    image: UploadFile = File(...),
    session_id: str | None = Form(default=None),
    message: str | None = Form(default=None),
    use_kindwise: bool = Form(default=False),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> StreamingResponse:
    async def event_stream():
        try:
            yield _sse("status", {"kind": "diagnosis", "detail": "analyzing"})
            result = await _run_diagnosis(
                image,
                session_id,
                message,
                current_user,
                db,
                use_kindwise=use_kindwise,
                include_product_marker=True,
            )
            yield _sse(
                "session",
                {"session_id": result.session_id, "image_url": result.image_url},
            )
            yield _sse("status", {"kind": "reviewing_results", "detail": "diagnosis_report"})
            if result.products:
                yield _sse("products", {"products": result.products})
            yield _sse("status", {"kind": "answering", "detail": "writing_response"})
            for chunk in _chunk_text(result.diagnosis_message):
                yield _sse("token", {"text": chunk})
                await asyncio.sleep(0.05)
            yield _sse(
                "done",
                {
                    "session_id": result.session_id,
                    "image_url": result.image_url,
                    "report": result.report,
                    "products": result.products,
                },
            )
        except HTTPException as exc:
            yield _sse("error", {"detail": exc.detail, "status_code": exc.status_code})
        except Exception as exc:  # noqa: BLE001 - report errors over the stream, not as a 500
            yield _sse("error", {"detail": str(exc)})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
