from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from agents.schemas.schemas import PlantHealthReport
from schemas.content import ProductCard

# The agent types the API accepts. Mirrors AGENT_CONFIGS in services/chat_service.py.
AgentType = Literal["main_agent", "plant_specialist", "region_agent"]
MessageType = Literal["text", "image", "diagnosis"]


class CreateSessionRequest(BaseModel):
    agent_type: AgentType = "main_agent"


class ChatSessionPublic(BaseModel):
    id: str
    agent_type: str
    title: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ChatMessagePublic(BaseModel):
    id: str
    role: str
    content: str
    message_type: MessageType = "text"
    image_url: str | None = None
    diagnosis_report: PlantHealthReport | None = None
    products: list[ProductCard] | None = None
    tool_calls: list[dict[str, Any]] | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class SendMessageRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)


class DiagnosisResponse(BaseModel):
    session_id: str
    image_url: str
    report: PlantHealthReport
    products: list[ProductCard] = []
