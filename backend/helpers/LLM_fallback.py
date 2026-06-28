import os
import base64
import json
import re

"""
LLM FALLBACK DIAGNOSTIC ROUTINE
What it does: Analyzes a plant photo with an OpenRouter vision model and returns a structured
PlantHealthReport. This is the diagnosis engine that runs when the primary (Kindwise) API is
unavailable, out of credits, or not configured — which, given Kindwise is optional, makes it
the default path in most setups.

Two-pass approach:
  Pass 1: Vision model diagnoses the plant image → PlantHealthReport JSON.
  Pass 2: Search Agronom product catalog for matching treatments, then call the LLM again
          to write a natural Georgian recommendation referencing real products.

Why we did it this way: Relying on a single third-party API is risky. By enforcing OpenRouter's
`response_format` against our Pydantic schema, even this fallback returns perfectly structured
Georgian JSON that the frontend can render without crashing.
"""

from agents.schemas.schemas import image_subject_format, openrouter_json_format
from config.config import PLANT_ANALYSIS_AGENT
from services.llm import chat_completion

import asyncio

PROMPT_PATH = os.path.join(os.path.dirname(__file__), "..", "agents", "prompts", "plantAnalyser.agent.md")


def _not_plant_report(confidence: float, reason: str | None = None) -> dict:
    return {
        "plant_name": None,
        "overall_status": "NOT_A_PLANT_IMAGE",
        "health_confidence": max(0.0, min(float(confidence), 1.0)),
        "top_conditions": [],
        "non_plant_reason": reason or "სურათში მცენარე ან სასოფლო-სამეურნეო დიაგნოზის ობიექტი მკაფიოდ არ ჩანს.",
    }


async def _read_base64(image_path: str) -> str:
    def read_file() -> str:
        with open(image_path, "rb") as file:
            return base64.b64encode(file.read()).decode("utf-8")

    return await asyncio.to_thread(read_file)


async def classify_image_subject(image_path: str) -> dict | None:
    """Checks whether the image is actually suitable for plant/crop diagnosis."""
    if not os.path.exists(image_path):
        raise FileNotFoundError(f"Target image file matching '{image_path}' was not found.")

    try:
        base64_image = await _read_base64(image_path)
        content = await chat_completion(
            model=PLANT_ANALYSIS_AGENT,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a strict image gatekeeper for a plant-health diagnosis flow. "
                        "Classify whether the main subject is a real plant, crop, leaf, fruit, "
                        "stem, root, field crop, orchard crop, or other plant part suitable for "
                        "agricultural diagnosis. If the image mainly shows people, animals, "
                        "buildings, tools, food, scenery, documents, screenshots, or any non-plant "
                        "subject, classify it as NON_PLANT_IMAGE. A small plant in the background "
                        "does not count unless it is the clear diagnosis target. Return only the "
                        "required JSON schema. Write the reason in Georgian."
                    ),
                },
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": "Is this image a plant/crop diagnosis target?"},
                        {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{base64_image}"}},
                    ],
                },
            ],
            response_format=image_subject_format,
        )
        return json.loads(content)
    except Exception as exc:  # noqa: BLE001
        print(f"Image subject gate skipped: {exc}")
        return None


def subject_is_non_plant(subject_check: dict | None) -> bool:
    if not subject_check:
        return False
    return (
        subject_check.get("subject") == "NON_PLANT_IMAGE"
        and float(subject_check.get("confidence") or 0.0) >= 0.65
    )


# Shown when the vision answer call fails outright, so the user still gets a graceful reply.
GENERAL_IMAGE_FALLBACK = {
    "ka": "ამ სურათზე მცენარეს ან სასოფლო-სამეურნეო ობიექტს ვერ ვამჩნევ, თუმცა სიამოვნებით დაგეხმარები.",
    "en": "I don't see a plant or an agricultural object in this image, but I'm happy to help.",
}
_GENERAL_IMAGE_DEFAULT_QUESTION = {
    "ka": "რა ჩანს ამ სურათზე? დამეხმარე.",
    "en": "What is shown in this image? Please help.",
}


async def general_image_answer(
    image_path: str,
    diagnosis_text: str | None = None,
    user_data: dict | None = None,
) -> dict:
    """
    The uploaded image is NOT a plant/crop. Instead of refusing, look at the image and answer
    the user's question (or briefly describe what is visible) in the language of their caption
    (Georgian by default). The "I'm specialized for agriculture" note is appended by the renderer.

    Returns a NOT_A_PLANT_IMAGE report whose `non_plant_reason` carries the answer, so it flows
    through the existing diagnosis pipeline (no product search runs for this status).
    """
    from services.language import detect_language, language_name

    language = detect_language(diagnosis_text)
    answer = ""
    try:
        base64_image = await _read_base64(image_path)
        system_prompt = (
            "You are AGROSI's helpful assistant. The user uploaded an image that is NOT a plant "
            "or crop, and may have asked a question about it. Do NOT refuse and do NOT say you "
            "only handle plants. Look at the image and directly answer the user's question; if "
            "there is no question, briefly and helpfully describe what is visible. Reply in "
            f"natural, conversational {language_name(language)}, a few sentences at most. Do not "
            "output JSON. Do not add any closing disclaimer about your specialty — the app appends "
            "that itself."
        )
        if user_data:
            system_prompt += f"\n\nUser context (use only if relevant): {user_data}"

        question = (diagnosis_text or "").strip() or _GENERAL_IMAGE_DEFAULT_QUESTION[language]
        content = await chat_completion(
            model=PLANT_ANALYSIS_AGENT,
            messages=[
                {"role": "system", "content": system_prompt},
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": question},
                        {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{base64_image}"}},
                    ],
                },
            ],
            temperature=0.4,
        )
        answer = (content or "").strip()
    except Exception as exc:  # noqa: BLE001 - a failed answer must not break the upload flow
        print(f"General image answer failed: {exc}")

    return {
        "plant_name": None,
        "overall_status": "NOT_A_PLANT_IMAGE",
        "health_confidence": 1.0,
        "top_conditions": [],
        "non_plant_reason": answer or GENERAL_IMAGE_FALLBACK[language],
    }


def _load_prompt(user_data: dict | None) -> str:
    with open(PROMPT_PATH, "r", encoding="utf-8") as file:
        system_prompt = file.read()
    if user_data:
        system_prompt += (
            f"\n\n--- USER CONTEXT ---\nUser Profile Data: {user_data}\n"
            "Consider this context (e.g., location, climate) when providing diagnosis and treatment."
        )
    return system_prompt


async def fallback_api_handler(
    image_path: str,
    user_data: dict | None = None,
    diagnosis_text: str | None = None,
    skip_subject_check: bool = False,
) -> dict | None:
    print("\n[FALLBACK TRIGGERED]: Running vision diagnosis via OpenRouter...")

    try:
        if not os.path.exists(image_path):
            raise FileNotFoundError(f"Target image file matching '{image_path}' was not found.")

        if not skip_subject_check:
            subject_check = await classify_image_subject(image_path)
            if subject_is_non_plant(subject_check):
                return await general_image_answer(image_path, diagnosis_text, user_data)

        base64_image = await _read_base64(image_path)
        system_prompt = await asyncio.to_thread(_load_prompt, user_data)

        user_text = (
            "Analyze this plant image directly as it is and provide your structured diagnosis. "
            "Do not assume any external plant-disease API result is available; base the diagnosis "
            "only on visible image evidence plus any user-provided symptoms/context."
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
        report = json.loads(content)

        product_text = await _search_and_recommend_products(report)
        if product_text:
            report["product_recommendation_text"] = product_text

        return report

    except Exception as fallback_error:  # noqa: BLE001 - diagnosis must never raise to the caller
        print(f"Fallback Error: {fallback_error}")
        return None


def _extract_keywords_from_fallback(report: dict) -> list[str]:
    """Pulls searchable Georgian keywords from a PlantHealthReport for product matching."""
    keywords: list[str] = []

    plant_name = (report.get("plant_name") or "").strip()
    if plant_name:
        keywords.append(plant_name)

    for condition in report.get("top_conditions", []) or []:
        condition_name = (condition.get("condition_name") or "").strip()
        if condition_name:
            keywords.append(condition_name)
        protocol = condition.get("intervention_protocol") or {}
        for category in ("chemical", "biological", "prevention"):
            steps = protocol.get(category, []) or []
            for step in steps:
                if not isinstance(step, str) or not step.strip():
                    continue
                tokens = re.split(r"[,\s]+", step.strip())
                for token in tokens:
                    token = token.strip().rstrip(".")
                    if len(token) >= 3:
                        keywords.append(token)

    seen: set[str] = set()
    unique: list[str] = []
    for kw in keywords:
        kw_lower = kw.lower()
        if kw_lower not in seen:
            seen.add(kw_lower)
            unique.append(kw)
    return unique[:15]


async def _search_and_recommend_products(report: dict) -> str | None:
    """
    Pass 2: search the Agronom catalog for products matching the diagnosis,
    then ask the LLM to write a natural Georgian recommendation.
    """
    keywords = _extract_keywords_from_fallback(report)
    if not keywords:
        return None

    try:
        from database.database import AsyncSessionLocal
        from crud.content import format_products_for_llm, search_products
        from services.product_filter import classify_report, gate_products

        async with AsyncSessionLocal() as db:
            candidates = await search_products(db, keywords, limit=20)
            # Keep only products that fit the diagnosed treatment class so we never recommend,
            # e.g., an insecticide for a bacterial disease. No fit → no recommendation block.
            ranked = gate_products(
                candidates,
                keywords,
                classify_report(report),
                plant_name=report.get("plant_name"),
                limit=5,
            )
            if not ranked:
                return None
            products = [product for product, _ in ranked]
            products_text = format_products_for_llm(products)
    except Exception as e:
        print(f"Product search in fallback skipped: {e}")
        return None

    try:
        condition_names = ", ".join(
            c.get("condition_name", "") for c in report.get("top_conditions", [])[:3]
        )
        plant = report.get("plant_name", "მცენარე")

        recommend_text = await chat_completion(
            model=PLANT_ANALYSIS_AGENT,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are the AGROSI plant specialist. A plant diagnosis was just completed. "
                        "Write a short, helpful Georgian-language recommendation referencing the "
                        "real Agronom.ge products below. Say 'შესაძლო შესატყვისი / შესაძლოა "
                        "დაგვეხმაროს' and advise following product label instructions. "
                        "Do NOT invent product names — only use the products listed."
                    ),
                },
                {
                    "role": "user",
                    "content": (
                        f"Plant: {plant}\n"
                        f"Conditions found: {condition_names}\n\n"
                        f"{products_text}\n\n"
                        "Write a recommendation for the farmer."
                    ),
                },
            ],
        )
        return recommend_text.strip() or None
    except Exception as e:
        print(f"Product recommendation LLM call failed: {e}")
        return None
