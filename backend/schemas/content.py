from pydantic import BaseModel, Field
from datetime import date


class NewsArticlePublic(BaseModel):
    id: str
    source: str
    title: str
    url: str
    summary: str | None = None
    content: str | None = None
    image_url: str | None = None
    published_at: date | None = None
    language: str = "ka"
    tags: list[str] | None = None
    content_type: str = "article"

    model_config = {"from_attributes": True}


class ProductCard(BaseModel):
    name: str
    price_gel: float | None = None
    image_url: str | None = None
    url: str
    summary: str | None = None
    usage_text: str | None = None
    category: str | None = None
    subcategory: str | None = None
    active_ingredient: str | None = None
    relevance: float = 0.0
