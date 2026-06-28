from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc, nullslast, select
from sqlalchemy.ext.asyncio import AsyncSession

from database.database import get_db
from models.content import NewsArticle
from crud.content import search_products
from schemas.content import NewsArticlePublic, ProductCard


router = APIRouter(prefix="/content", tags=["content"])


PRODUCT_INTENT_FILTERS = {
    "fungicide": {"required_subcategories": ["phungicidebi"]},
    "insecticide": {"required_subcategories": ["inseqticidebi"]},
    "herbicide": {"required_subcategories": ["herbicidebi"]},
    "fertilizer": {"required_categories": ["sasuqebi"]},
}


@router.get("/news", response_model=list[NewsArticlePublic])
async def list_news(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> list[NewsArticlePublic]:
    result = await db.execute(
        select(NewsArticle)
        .order_by(nullslast(desc(NewsArticle.published_at)), desc(NewsArticle.created_at))
        .offset(offset)
        .limit(limit)
    )
    return list(result.scalars().all())


@router.get("/products/search", response_model=list[ProductCard])
async def search_product_cards(
    q: str = Query(min_length=2, max_length=240),
    limit: int = Query(default=4, ge=1, le=12),
    intent: str | None = Query(default=None, pattern="^(fungicide|insecticide|herbicide|fertilizer)$"),
    db: AsyncSession = Depends(get_db),
) -> list[ProductCard]:
    keywords = [keyword.strip() for keyword in q.replace(",", " ").split() if keyword.strip()]
    filters = PRODUCT_INTENT_FILTERS.get(intent or "", {})
    products = await search_products(db, keywords, limit=limit, **filters)
    cards: list[ProductCard] = []
    for product in products:
        relevance = sum(
            1
            for keyword in keywords
            if keyword.lower()
            in " ".join(
                [
                    product.name or "",
                    product.summary or "",
                    product.description or "",
                    product.target_text or "",
                    product.usage_text or "",
                    product.active_ingredient or "",
                ]
            ).lower()
        )
        cards.append(
            ProductCard(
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
        )
    return cards
