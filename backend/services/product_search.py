"""
Product search service — bridges plant diagnosis results to the products database.
"""

import re
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from crud.content import SAFETY_DISCLAIMER, format_products_for_llm, search_products
from schemas.content import ProductCard
from services.product_filter import (
    _SCORE_NORM,
    classify_problem,
    classify_report,
    gate_products,
)

# Pull a wider candidate pool from the keyword search than we ultimately show, so the relevance
# gate has room to drop unsuitable products and still return a full carousel.
_CANDIDATE_MULTIPLIER = 4


def _product_to_card(product, relevance: float) -> ProductCard:
    return ProductCard(
        name=product.name,
        price_gel=product.price_gel,
        image_url=product.image_url,
        url=product.url,
        summary=product.summary,
        usage_text=product.usage_text,
        category=product.category,
        subcategory=product.subcategory,
        active_ingredient=product.active_ingredient,
        relevance=float(relevance),
    )


def _extract_keywords_from_report(report: dict[str, Any]) -> list[str]:
    """Pulls searchable Georgian keywords from a PlantHealthReport dict."""
    if report.get("overall_status") == "NOT_A_PLANT_IMAGE":
        return []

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


async def find_products_for_diagnosis(
    db: AsyncSession,
    report: dict[str, Any],
    limit: int = 5,
) -> list[ProductCard]:
    """
    Finds catalog products that can actually TREAT the diagnosed problem.

    Products are matched by keyword, then gated to the diagnosis's treatment class so an
    insecticide or fertilizer is never recommended for a bacterial disease. Returns [] when
    nothing suitable is found — the caller then shows no carousel at all.
    """
    keywords = _extract_keywords_from_report(report)
    if not keywords:
        return []

    candidates = await search_products(db, keywords, limit=limit * _CANDIDATE_MULTIPLIER)
    ranked = gate_products(
        candidates,
        keywords,
        classify_report(report),
        plant_name=report.get("plant_name"),
        limit=limit,
    )
    return [_product_to_card(product, relevance) for product, relevance in ranked]


async def search_products_for_chat(
    db,
    keywords_text: str,
    limit: int = 5,
) -> tuple[list[ProductCard], str]:
    """
    Searches products from a raw keyword string (used by the MCP tool / chat agent).
    Returns (cards, formatted_llm_text).

    The query text is classified into a treatment class and the results are gated the same way
    as the diagnosis carousel, so the agent is only handed products that fit the problem. When
    nothing qualifies it returns no cards (the agent answers without recommending a product).
    """
    keywords = [kw.strip() for kw in re.split(r"[,;\s]+", keywords_text) if kw.strip()]
    if not keywords:
        return [], "No keywords provided for product search."

    candidates = await search_products(db, keywords, limit=limit * _CANDIDATE_MULTIPLIER)
    ranked = gate_products(candidates, keywords, {classify_problem(keywords_text)}, limit=limit)

    gated_products = [product for product, _ in ranked]
    scores = {product.id: int(round(relevance * _SCORE_NORM)) for product, relevance in ranked}
    cards = [_product_to_card(product, relevance) for product, relevance in ranked]
    llm_text = format_products_for_llm(gated_products, scores)
    return cards, llm_text
