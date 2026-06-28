from pydantic import BaseModel, Field
from typing import List, Optional
from enum import Enum

def pydantic_to_openrouter_schema(model: type[BaseModel], schema_name: str):
    """Converts a Pydantic model to a strict OpenRouter json_schema payload."""
    raw_schema = model.model_json_schema()

    def make_strict(d):
        if isinstance(d, dict):
            if d.get("type") == "object" and "properties" in d:
                d["additionalProperties"] = False
            for v in d.values():
                make_strict(v)
        elif isinstance(d, list):
            for item in d:
                make_strict(item)
                
    make_strict(raw_schema)
    return {
        "type": "json_schema",
        "json_schema": {
            "name": schema_name,
            "strict": True,  # Forces model compatibility engine
            "schema": raw_schema,
        },
    }
    

class PlantStatus(str, Enum):
    HEALTHY = "HEALTHY / NORMAL"
    UNHEALTHY = "UNHEALTHY / STRESSED"
    NOT_PLANT = "NOT_A_PLANT_IMAGE"


class ImageSubject(str, Enum):
    PLANT_OR_CROP = "PLANT_OR_CROP"
    NON_PLANT_IMAGE = "NON_PLANT_IMAGE"
    UNCLEAR = "UNCLEAR"


class ImageSubjectCheck(BaseModel):
    subject: ImageSubject = Field(..., description="Whether the image contains a real plant/crop as the main diagnosis target.")
    confidence: float = Field(..., description="Confidence score for the subject classification (0.0 to 1.0).")
    reason: str = Field(..., description="Short Georgian explanation of what is visible in the image.")

class InterventionProtocol(BaseModel):
    prevention: List[str] = Field(default_factory=list, description="Prevention steps and cultural controls in Georgian.")
    biological: List[str] = Field(default_factory=list, description="Biological treatments or organic remedies in Georgian.")
    chemical: List[str] = Field(default_factory=list, description="Chemical interventions, fungicides, or pesticides in Georgian.")

class PlantCondition(BaseModel):
    condition_name: str = Field(..., description="Name of the suspected plant disease or condition in Georgian.")
    probability_match: float = Field(..., description="Confidence score or probability match (0.0 to 1.0).")
    description: str = Field(..., description="Detailed description of the condition and its symptoms in Georgian.")
    intervention_protocol: InterventionProtocol = Field(..., description="Step-by-step healing and management protocols. in Georgian")

class PlantHealthReport(BaseModel):
    plant_name: Optional[str] = Field(None, description="Identified common name of the plant in Georgian (if recognizable).")
    overall_status: PlantStatus = Field(..., description="The overall determined health state of the target plant. in Georgian")
    health_confidence: float = Field(..., description="Confidence score for the health assessment (0.0 to 1.0).")
    top_conditions: List[PlantCondition] = Field(default_factory=list, description="List of top suspected conditions sorted by highest probability. in Georgian")
    non_plant_reason: Optional[str] = Field(None, description="Georgian explanation when overall_status is NOT_A_PLANT_IMAGE.")
    
    
    
openrouter_json_format = pydantic_to_openrouter_schema(PlantHealthReport, "PlantHealthReport")
image_subject_format = pydantic_to_openrouter_schema(ImageSubjectCheck, "ImageSubjectCheck")


# ---------------------------------------------------------------------------
# Agent Action Schema
# ---------------------------------------------------------------------------

class ActionType(str, Enum):
    QUERY          = "query"          # Agent wants to look up a Georgian region from the DB
    WEB_SEARCH     = "web_search"     # Agent wants live data from the internet
    PRODUCT_SEARCH = "product_search" # Agent wants to search the Agronom product catalog
    WEATHER        = "weather"        # Agent wants live land-level weather
    ENVIRONMENT    = "environment"    # Agent wants land-level soil/recent climate context
    TALK           = "talk"           # Agent has enough info and is responding directly

class AgentAction(BaseModel):
    """
    The mandatory output schema for ALL AGROSI chat agents.

    action  : What the agent wants to do next.
    region  : Filled when action = "query". The Georgian region name (English or Georgian).
    query   : Filled when action = "web_search", "product_search", "weather", or "environment". The search keywords or land/location name.
    latitude/longitude: Filled when action = "weather" or "environment" and land coordinates are known.
    content : Filled ONLY when action = "talk". The final Georgian response text.
    """
    action: ActionType = Field(..., description="'query' for regions, 'web_search' for live info, 'product_search' for Agronom catalog, 'weather' for live land weather, 'environment' for soil/recent climate, 'talk' to respond.")
    region: Optional[str] = Field(None, description="When action='query': the Georgian region name.")
    query:  Optional[str] = Field(None, description="When action='web_search' or action='product_search': search keywords. When action='weather' or action='environment': land or location name.")
    latitude: Optional[float] = Field(None, description="When action='weather' or action='environment': land latitude from USER CONTEXT if available.")
    longitude: Optional[float] = Field(None, description="When action='weather' or action='environment': land longitude from USER CONTEXT if available.")
    content: Optional[str] = Field(None, description="When action='talk': the full response text in natural Georgian language.")

agent_action_format = pydantic_to_openrouter_schema(AgentAction, "AgentAction")


# ---------------------------------------------------------------------------
# Chat Session Memory Schema
# ---------------------------------------------------------------------------

class SessionStructuredMemory(BaseModel):
    conversation_facts: List[str] = Field(default_factory=list, description="Durable facts from older conversation turns.")
    user_profile: List[str] = Field(default_factory=list, description="User identity, preferences, language, and experience facts.")
    farm_context: List[str] = Field(default_factory=list, description="Regions, lands, crops, soil, season, and farm constraints.")
    diagnoses: List[str] = Field(default_factory=list, description="Structured plant diagnosis facts shown earlier.")
    products_shown: List[str] = Field(default_factory=list, description="Real product cards or catalog products already shown to the user.")
    images: List[str] = Field(default_factory=list, description="Uploaded image facts, image URLs, and user notes.")
    tool_calls: List[str] = Field(default_factory=list, description="Tool calls already made and their useful results.")
    open_questions: List[str] = Field(default_factory=list, description="Unresolved user needs or promised follow-ups.")
    preferences: List[str] = Field(default_factory=list, description="User communication, farming, treatment, or product preferences.")
    safety_notes: List[str] = Field(default_factory=list, description="Safety constraints, dosage cautions, or label/waiting-period reminders.")


class SessionMemoryUpdate(BaseModel):
    session_summary: str = Field(..., description="Compact summary of all older messages in Georgian or the user's language.")
    structured_memory: SessionStructuredMemory = Field(..., description="Structured durable memory extracted from older messages.")


session_memory_format = pydantic_to_openrouter_schema(SessionMemoryUpdate, "SessionMemoryUpdate")
