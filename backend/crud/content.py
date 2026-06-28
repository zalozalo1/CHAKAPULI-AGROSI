"""
Content CRUD — product search for the AGROSI chatbot.
Only reads (search) is exposed; writes are handled by the seed script.
"""

from sqlalchemy import or_, select, text
from sqlalchemy import String as SAString
from sqlalchemy.ext.asyncio import AsyncSession

from models.content import Product


_SEARCH_FIELDS = [
    Product.name,
    Product.summary,
    Product.description,
    Product.target_text,
    Product.usage_text,
    Product.active_ingredient,
]

SAFETY_DISCLAIMER = (
    "შესაძლო შესატყვისია / შესაძლოა დაგვეხმაროს. "
    "აუცილებლად დაიცავით პროდუქტის ეტიკეტზე მითითებული ინსტრუქცია, დოზირება, "
    "ლოდინის პერიოდი. თუ ზუსტად არ იცით, გაიარეთ კონსულტაცია აგრონომთან."
)


async def search_products(
    db: AsyncSession,
    keywords: list[str],
    limit: int = 8,
    required_subcategories: list[str] | None = None,
    excluded_subcategories: list[str] | None = None,
    required_categories: list[str] | None = None,
) -> list[Product]:
    """
    Score products by how many searchable fields contain each keyword (ILIKE).
    Results are ranked by total match count, best matches first.
    """
    if not keywords:
        return []

    scored = {}
    for keyword in keywords:
        pattern = f"%{keyword}%"
        conditions = [field.ilike(pattern) for field in _SEARCH_FIELDS]
        query = select(Product).where(or_(*conditions))
        if required_subcategories:
            query = query.where(Product.subcategory.in_(required_subcategories))
        if excluded_subcategories:
            query = query.where(Product.subcategory.not_in(excluded_subcategories))
        if required_categories:
            query = query.where(Product.category.in_(required_categories))
        result = await db.execute(
            query.limit(limit * 4)
        )
        for product in result.scalars().all():
            pid = product.id
            scored[pid] = scored.get(pid, 0) + 1

    if not scored:
        return []

    ranked = sorted(scored.items(), key=lambda x: x[1], reverse=True)[:limit]
    ranked_ids = [pid for pid, _ in ranked]

    all_products = await db.execute(
        select(Product).filter(Product.id.in_(ranked_ids))
    )
    product_map = {p.id: p for p in all_products.scalars().all()}
    return [product_map[pid] for pid in ranked_ids if pid in product_map]


def format_product_for_llm(product: Product, relevance: int) -> str:
    """Formats a single product into a compact text block the LLM can read."""
    parts = [f"  • {product.name}"]
    if product.active_ingredient:
        parts.append(f"    Active: {product.active_ingredient}")
    if product.summary:
        parts.append(f"    Summary: {product.summary}")
    if product.target_text:
        parts.append(f"    Targets: {product.target_text[:200]}")
    if product.price_gel is not None:
        parts.append(f"    Price: {product.price_gel} GEL")
    if product.url:
        parts.append(f"    URL: {product.url}")
    return "\n".join(parts)


def format_products_for_llm(products: list[Product], scores: dict[str, int] | None = None) -> str:
    """Formats a list of products into a text block for LLM consumption."""
    if not products:
        return "No matching products found in the database."
    blocks = []
    for p in products:
        relevance = scores.get(p.id, 0) if scores else 0
        blocks.append(format_product_for_llm(p, relevance))
    header = "DATABASE PRODUCT MATCHES (real products — only recommend these):"
    disclaimer = f"\n\nSAFETY NOTE: {SAFETY_DISCLAIMER}"
    return f"{header}\n\n" + "\n\n".join(blocks) + disclaimer
