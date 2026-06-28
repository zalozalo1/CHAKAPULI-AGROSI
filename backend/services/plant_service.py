import os
import json
import base64
import asyncio
import re

"""
PLANT IMAGE ANALYSIS SERVICE
What it does: Coordinates the visual analysis of plant photos for diseases and returns a
structured Georgian PlantHealthReport.

Pipeline:
  1. (Optional) Kindwise scientific disease recognition — used only if the `kindwise` SDK is
     installed AND a KINDWISE key is configured.
  2. An OpenRouter vision node translates/structures the result into our Georgian JSON schema,
     also visually inferring the plant's common name. Matched Agronom products are injected
     into the translation prompt so the LLM can reference real catalog items.
  3. If Kindwise is unavailable or anything fails, it routes to the OpenRouter-only fallback in
     helpers/LLM_fallback.py — guaranteeing the frontend always receives valid structured data.
"""

from helpers.LLM_fallback import (
    classify_image_subject,
    fallback_api_handler,
    general_image_answer,
    subject_is_non_plant,
)
from agents.schemas.schemas import openrouter_json_format
from config.config import PLANT_HEALTH_API, PLANT_ANALYSIS_AGENT
from services.llm import chat_completion

# Kindwise is an optional enhancement. Without it (the common case) we use the vision pipeline.
try:
    from kindwise import PlantApi
except ImportError:  # pragma: no cover - optional dependency
    PlantApi = None


async def translate_to_georgian_json(
    kindwise_output: str,
    image_path: str,
    user_data: dict | None = None,
    diagnosis_text: str | None = None,
) -> dict | None:
    """
    Translates raw Kindwise English output into the structured Georgian JSON, passing the image
    along so the model can visually identify the plant's common name. Matched Agronom products
    are searched and injected into the prompt so the LLM can reference real catalog items.
    """
    print("🌐 Routing primary report to vision node to conform to schema...")
    try:
        def read_file() -> str:
            with open(image_path, "rb") as file:
                return base64.b64encode(file.read()).decode("utf-8")

        base64_image = await asyncio.to_thread(read_file)

        # Search Agronom products matching the Kindwise diagnosis
        products_block = await _fetch_products_for_kindwise(kindwise_output)

        system_prompt = (
            "You are an agricultural plant specialist and translator for the AGROSI platform. "
            "You are an expert in Georgian crop diseases, their symptoms, and available treatments "
            "from Georgia's agricultural product catalog (Agronom.ge).\n\n"
            "YOUR TASK: Translate the following plant diagnosis data from English into Georgian, "
            "strictly adhering to the output JSON schema (PlantHealthReport). Additionally, analyze "
            "the provided image to identify the plant's common Georgian name and fill in the "
            "'plant_name' field.\n\n"
            "When writing chemical treatment recommendations in the 'intervention_protocol.chemical' "
            "array, reference specific products from the catalog below by name and active ingredient. "
            "For biological and prevention steps, recommend product categories without inventing names."
        )
        if products_block:
            system_prompt += f"\n\n{products_block}"
        if user_data:
            system_prompt += (
                f"\n\n--- USER CONTEXT ---\nUser Profile Data: {user_data}\n"
                "Tailor your advice (region-specific disease names, climate considerations) if relevant."
            )

        user_text = (
            f"Here is the raw plant health data:\n\n{kindwise_output}\n\n"
            "Please format this into the requested Georgian JSON schema, visually identify the plant, "
            "and include product recommendations in your intervention protocols."
        )
        if diagnosis_text:
            user_text += f"\n\nUser-provided symptoms/context:\n{diagnosis_text}"

        content = await chat_completion(
            model=PLANT_ANALYSIS_AGENT,
            messages=[
                {"role": "system", "content": system_prompt},
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": user_text},
                        {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{base64_image}"}},
                    ],
                },
            ],
            response_format=openrouter_json_format,
        )
        return json.loads(content)

    except Exception as trans_err:  # noqa: BLE001
        print(f"Translation error: {trans_err}")
        return None


def _extract_kindwise_keywords(kindwise_output: str) -> list[str]:
    """Pulls English disease names and treatment terms from raw Kindwise text for product search."""
    keywords: list[str] = []
    for line in kindwise_output.split("\n"):
        match = re.search(r"Condition:\s*(.+)", line, re.IGNORECASE)
        if match:
            name = match.group(1).strip()
            if "(" in name:
                name = name.split("(")[0].strip()
            keywords.append(name)
    try:
        treatments_start = kindwise_output.find('"treatment"')
        if treatments_start != -1:
            treatments_text = kindwise_output[treatments_start:]
            for word in re.findall(r'"([^"]+)"', treatments_text):
                if len(word) > 2 and word.lower() not in ("treatment", "biological", "chemical", "prevention", "description", "none"):
                    keywords.append(word)
    except Exception:
        pass
    seen: set[str] = set()
    unique: list[str] = []
    for kw in keywords:
        kw_lower = kw.lower()
        if kw_lower not in seen:
            seen.add(kw_lower)
            unique.append(kw)
    return unique[:10]


async def _fetch_products_for_kindwise(kindwise_output: str) -> str:
    """Searches the Agronom catalog for products matching the Kindwise diagnosis."""
    keywords = _extract_kindwise_keywords(kindwise_output)
    if not keywords:
        return ""
    try:
        from database.database import AsyncSessionLocal
        from crud.content import format_products_for_llm, search_products
        from services.product_filter import classify_problem, gate_products

        async with AsyncSessionLocal() as db:
            candidates = await search_products(db, keywords, limit=20)
            # Only feed the translator products that fit the diagnosed treatment class, so it
            # can't reference an off-target product (e.g. an insecticide for a bacterial wilt).
            ranked = gate_products(
                candidates,
                keywords,
                {classify_problem(kindwise_output)},
                limit=5,
            )
            if not ranked:
                return ""
            return format_products_for_llm([product for product, _ in ranked])
    except Exception as e:
        print(f"Product fetch for translator skipped: {e}")
        return ""


def build_kindwise_raw_report(result) -> str:
    """Builds a raw text representation of the Kindwise result to feed to the translation prompt."""
    is_healthy = result.is_healthy.binary
    probability = result.is_healthy.probability

    report = [f"Is Healthy: {is_healthy} (Confidence: {probability:.2%})"]
    suggestions = result.disease.suggestions
    if suggestions:
        sorted_suggestions = sorted(suggestions, key=lambda x: x.probability, reverse=True)
        for suggestion in sorted_suggestions[:3]:
            report.append(f"Condition: {suggestion.name} (Match: {suggestion.probability:.2%})")
            details = getattr(suggestion, "details", None) or {}
            report.append(f"Description: {details.get('description', 'None')}")
            treatment = details.get("treatment", {})
            report.append(f"Treatments: {json.dumps(treatment)}")
    else:
        report.append("No disease markers detected.")
    return "\n".join(report)


def sync_kindwise_call(api, image_path):
    return api.health_assessment(image_path, details=["description", "treatment"])


async def analyze_plant_image(
    image_path: str,
    force_fallback: bool = False,
    user_data: dict | None = None,
    diagnosis_text: str | None = None,
) -> dict | None:
    """
    Primary entrypoint for analyzing plant images.
    Returns a dict matching the PlantHealthReport schema (or None if everything fails).
    """
    if not os.path.exists(image_path):
        raise FileNotFoundError(f"Image not found at path: {image_path}")

    subject_check = await classify_image_subject(image_path)
    if subject_is_non_plant(subject_check):
        # Not a plant/crop: don't refuse — look at the image and answer the user's question.
        # The renderer adds the "specialized for agriculture" note at the end.
        return await general_image_answer(image_path, diagnosis_text, user_data)

    kindwise_available = PlantApi is not None and bool(PLANT_HEALTH_API)

    if not force_fallback and kindwise_available:
        try:
            print("Attempting primary Kindwise analysis...")
            api = PlantApi(api_key=PLANT_HEALTH_API)
            identification = await asyncio.to_thread(sync_kindwise_call, api, image_path)
            result = identification.result

            raw_report = build_kindwise_raw_report(result)
            structured = await translate_to_georgian_json(
                raw_report,
                image_path,
                user_data,
                diagnosis_text,
            )
            if structured:
                return structured
            print("Translation failed, routing to fallback analyzer...")
        except Exception as primary_api_error:  # noqa: BLE001
            print(f"Primary API failed: {primary_api_error}")

    return await fallback_api_handler(image_path, user_data, diagnosis_text, skip_subject_check=True)
