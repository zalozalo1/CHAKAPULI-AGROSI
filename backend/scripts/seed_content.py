from __future__ import annotations

import argparse
import asyncio
import json
import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert

from database.database import AsyncSessionLocal
from models.content import NewsArticle, Product


BACKEND_DIR = Path(__file__).resolve().parents[1]
ARTICLE_FILES = (
    "geostat_articles.json",
    "rda_articles.json",
    "mepa_articles.json",
    "bm_articles.json",
    "commersant_articles.json",
    "bpn_articles.json",
    "forbes_ge_articles.json",
)
PRODUCT_FILES = ("agronom_products.json",)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def load_json(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        raise FileNotFoundError(f"Seed file not found: {path}")
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, list):
        raise ValueError(f"Seed file must contain a JSON array: {path}")
    return [item for item in payload if isinstance(item, dict)]


def parse_date(value: Any) -> date | None:
    if not value:
        return None
    if isinstance(value, date):
        return value
    text = str(value).strip()
    if not text:
        return None
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00")).date()
    except ValueError:
        pass
    try:
        return datetime.strptime(text[:10], "%Y-%m-%d").date()
    except ValueError:
        return None


def article_content_type(item: dict[str, Any]) -> str:
    if item.get("content_type"):
        return str(item["content_type"])
    source = str(item.get("source") or "").lower()
    url = str(item.get("url") or "").lower()
    if source == "geostat" or url.endswith((".xlsx", ".xls", ".csv", ".pdf")):
        return "dataset"
    return "article"


def article_row(item: dict[str, Any], now: datetime) -> dict[str, Any]:
    return {
        "id": str(uuid.uuid4()),
        "source": item.get("source") or "Unknown",
        "title": item.get("title") or "Untitled",
        "url": item["url"],
        "summary": item.get("summary"),
        "content": item.get("content"),
        "image_url": item.get("image_url"),
        "published_at": parse_date(item.get("published_at")),
        "language": item.get("language") or "ka",
        "tags": item.get("tags") or [],
        "content_type": article_content_type(item),
        "raw_data": item,
        "created_at": now,
        "updated_at": now,
    }


def product_row(item: dict[str, Any], now: datetime) -> dict[str, Any]:
    return {
        "id": str(uuid.uuid4()),
        "source": item.get("source") or "Agronom",
        "source_product_id": item.get("product_id"),
        "name": item.get("name") or "Untitled",
        "url": item["url"],
        "category": item.get("category"),
        "subcategory": item.get("subcategory"),
        "category_paths": item.get("category_paths") or [],
        "price_gel": item.get("price_gel"),
        "currency": item.get("currency") or "GEL",
        "availability": item.get("availability"),
        "image_url": item.get("image_url"),
        "active_ingredient": item.get("active_ingredient"),
        "summary": item.get("summary"),
        "description": item.get("description"),
        "usage_text": item.get("usage_text"),
        "target_text": item.get("target_text"),
        "tags": item.get("tags") or [],
        "language": item.get("language") or "ka",
        "content_type": item.get("content_type") or "product",
        "raw_data": item,
        "created_at": now,
        "updated_at": now,
    }


async def upsert_rows(model, rows: list[dict[str, Any]], update_columns: tuple[str, ...]) -> int:
    if not rows:
        return 0
    async with AsyncSessionLocal() as db:
        statement = insert(model).values(rows)
        update_values = {column: getattr(statement.excluded, column) for column in update_columns}
        statement = statement.on_conflict_do_update(index_elements=["url"], set_=update_values)
        await db.execute(statement)
        await db.commit()
    return len(rows)


async def seed_articles(files: tuple[str, ...]) -> int:
    rows: list[dict[str, Any]] = []
    now = utc_now()
    for filename in files:
        for item in load_json(BACKEND_DIR / filename):
            if item.get("url"):
                rows.append(article_row(item, now))
    return await upsert_rows(
        NewsArticle,
        rows,
        (
            "source",
            "title",
            "summary",
            "content",
            "image_url",
            "published_at",
            "language",
            "tags",
            "content_type",
            "raw_data",
            "updated_at",
        ),
    )


async def seed_products(files: tuple[str, ...]) -> int:
    rows: list[dict[str, Any]] = []
    now = utc_now()
    for filename in files:
        for item in load_json(BACKEND_DIR / filename):
            if item.get("url"):
                rows.append(product_row(item, now))
    return await upsert_rows(
        Product,
        rows,
        (
            "source",
            "source_product_id",
            "name",
            "category",
            "subcategory",
            "category_paths",
            "price_gel",
            "currency",
            "availability",
            "image_url",
            "active_ingredient",
            "summary",
            "description",
            "usage_text",
            "target_text",
            "tags",
            "language",
            "content_type",
            "raw_data",
            "updated_at",
        ),
    )


async def counts() -> tuple[int, int]:
    async with AsyncSessionLocal() as db:
        article_count = (await db.execute(select(func.count()).select_from(NewsArticle))).scalar_one()
        product_count = (await db.execute(select(func.count()).select_from(Product))).scalar_one()
    return int(article_count), int(product_count)


async def main() -> int:
    parser = argparse.ArgumentParser(description="Seed scraped articles and Agronom products into PostgreSQL.")
    parser.add_argument("--skip-articles", action="store_true", help="Do not import article JSON files.")
    parser.add_argument("--skip-products", action="store_true", help="Do not import product JSON files.")
    args = parser.parse_args()

    imported_articles = 0 if args.skip_articles else await seed_articles(ARTICLE_FILES)
    imported_products = 0 if args.skip_products else await seed_products(PRODUCT_FILES)
    article_count, product_count = await counts()

    print(f"Seeded/updated article records: {imported_articles}")
    print(f"Seeded/updated product records: {imported_products}")
    print(f"Database article count: {article_count}")
    print(f"Database product count: {product_count}")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
