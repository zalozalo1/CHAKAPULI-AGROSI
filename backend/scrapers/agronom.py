from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import asdict, dataclass
from html import unescape
from html.parser import HTMLParser
from pathlib import Path

from .common import LinkExtractor, clean_text, fetch_text


BASE_URL = "https://agronom.com.ge"
HOME_URL = f"{BASE_URL}/ka"
SOURCE = "Agronom"
SKIP_PATH_PARTS = {"/teqnika/"}


@dataclass(frozen=True)
class AgronomProduct:
    source: str
    name: str
    url: str
    category: str
    subcategory: str
    category_paths: list[str]
    product_id: str | None
    price_gel: float | None
    currency: str | None
    availability: str | None
    image_url: str | None
    active_ingredient: str | None
    summary: str | None
    description: str | None
    usage_text: str | None
    target_text: str | None
    tags: list[str]
    language: str = "ka"
    content_type: str = "product"


class ProductPageParser(HTMLParser):
    def __init__(self, url: str) -> None:
        super().__init__(convert_charrefs=True)
        self.url = url
        self.meta: dict[str, str] = {}
        self.text_parts: list[str] = []
        self._skip_depth = 0
        self._capture_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag = tag.lower()
        attrs_dict = dict(attrs)
        if tag in {"script", "style", "noscript", "svg", "nav", "footer"}:
            self._skip_depth += 1
            return
        if tag == "meta":
            key = (attrs_dict.get("property") or attrs_dict.get("name") or attrs_dict.get("itemprop") or "").lower()
            value = attrs_dict.get("content")
            if key and value:
                self.meta[key] = clean_text(value) or value
        if tag in {"p", "table", "h1", "h2", "h3", "li"}:
            self._capture_depth += 1

    def handle_data(self, data: str) -> None:
        if self._skip_depth or not self._capture_depth:
            return
        text = clean_text(data)
        if text:
            self.text_parts.append(text)

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag in {"script", "style", "noscript", "svg", "nav", "footer"} and self._skip_depth:
            self._skip_depth -= 1
        if tag in {"p", "table", "h1", "h2", "h3", "li"} and self._capture_depth:
            self._capture_depth -= 1


@dataclass(frozen=True)
class ProductLink:
    title: str
    url: str
    category_paths: list[str]


def scrape_products(limit: int | None = None) -> list[AgronomProduct]:
    product_links = collect_product_links()
    products: list[AgronomProduct] = []

    for link in product_links:
        if limit and len(products) >= limit:
            break
        try:
            product = scrape_product(link)
        except (TimeoutError, urllib.error.URLError, UnicodeError, ValueError):
            continue
        if product:
            products.append(product)

    return products


def collect_product_links() -> list[ProductLink]:
    category_urls = collect_category_urls()
    by_id: dict[str, ProductLink] = {}
    no_id_seen: set[str] = set()
    no_id_products: list[ProductLink] = []

    for category_url in category_urls:
        category_path = category_path_from_url(category_url)
        url = f"{category_url}?per_page=96"
        try:
            html = fetch_text(url, timeout=30)
        except (TimeoutError, urllib.error.URLError, UnicodeError):
            continue
        extractor = LinkExtractor(category_url)
        extractor.feed(html)
        for link in extractor.links:
            normalized = strip_fragment(link.url)
            if not is_product_url(normalized):
                continue
            product_id = product_id_from_url(normalized)
            if product_id:
                existing = by_id.get(product_id)
                if existing:
                    paths = list(dict.fromkeys([*existing.category_paths, category_path]))
                    by_id[product_id] = ProductLink(title=existing.title or link.title, url=existing.url, category_paths=paths)
                else:
                    by_id[product_id] = ProductLink(title=link.title, url=normalized, category_paths=[category_path])
            elif normalized not in no_id_seen:
                no_id_seen.add(normalized)
                no_id_products.append(ProductLink(title=link.title, url=normalized, category_paths=[category_path]))

    products = [*by_id.values(), *no_id_products]
    products.sort(key=lambda item: product_id_from_url(item.url) or "0")
    return products


def collect_category_urls() -> list[str]:
    html = fetch_text(HOME_URL, timeout=30)
    extractor = LinkExtractor(HOME_URL)
    extractor.feed(html)
    categories: list[str] = []
    seen: set[str] = set()

    for link in extractor.links:
        url = strip_fragment(link.url)
        if not is_category_url(url) or url in seen:
            continue
        seen.add(url)
        categories.append(url)

    return categories


def scrape_product(link: ProductLink) -> AgronomProduct | None:
    html = fetch_text(link.url, timeout=30)
    parser = ProductPageParser(link.url)
    parser.feed(html)

    category, subcategory = category_from_url(link.url)
    product_id = product_id_from_url(link.url)
    meta = parser.meta
    summary = meta.get("description") or meta.get("og:description") or clean_card_title(link.title)
    active_ingredient = meta.get("og:title") or meta.get("twitter:title")
    name = product_name(summary, link.url)
    description = build_description(parser.text_parts, name, active_ingredient) or summary
    usage_text = extract_usage_text(description)
    target_text = extract_target_text(description)

    if not name:
        return None

    return AgronomProduct(
        source=SOURCE,
        name=name,
        url=link.url,
        category=category,
        subcategory=subcategory,
        category_paths=link.category_paths,
        product_id=product_id,
        price_gel=parse_float(meta.get("product:price:amount")) or price_from_title(link.title),
        currency=meta.get("product:price:currency") or "GEL",
        availability=meta.get("product:availability"),
        image_url=meta.get("product:image_link") or meta.get("og:image") or meta.get("twitter:image") or meta.get("image"),
        active_ingredient=active_ingredient,
        summary=summary,
        description=description,
        usage_text=usage_text,
        target_text=target_text,
        tags=tags_for(category, subcategory, description),
    )


def is_category_url(url: str) -> bool:
    if "/ka/produqcia/" not in url:
        return False
    if any(part in url for part in SKIP_PATH_PARTS):
        return False
    return not re.search(r"/\d+-[^/]+$", urllib.parse.urlparse(url).path)


def is_product_url(url: str) -> bool:
    if "/ka/produqcia/" not in url:
        return False
    if any(part in url for part in SKIP_PATH_PARTS):
        return False
    return bool(re.search(r"/\d+-[^/]+$", urllib.parse.urlparse(url).path))


def category_from_url(url: str) -> tuple[str, str]:
    parts = urllib.parse.urlparse(url).path.strip("/").split("/")
    try:
        idx = parts.index("produqcia")
        return readable_slug(parts[idx + 1]), readable_slug(parts[idx + 2])
    except (ValueError, IndexError):
        return "", ""


def category_path_from_url(url: str) -> str:
    category, subcategory = category_from_url(url)
    return "/".join(part for part in [category, subcategory] if part)


def product_id_from_url(url: str) -> str | None:
    match = re.search(r"/(\d+)-[^/]+$", urllib.parse.urlparse(url).path)
    return match.group(1) if match else None


def product_name(summary: str | None, url: str) -> str:
    if summary:
        text = clean_text(summary) or ""
        match = re.search(r"\s[–-]\s", text)
        if match:
            candidate = text[: match.start()].strip()
            if candidate:
                return candidate
        if text:
            return text
    slug = urllib.parse.urlparse(url).path.rsplit("/", 1)[-1]
    slug = re.sub(r"^\d+-", "", slug)
    return readable_slug(slug)


def clean_card_title(title: str) -> str | None:
    text = clean_text(title)
    if not text:
        return None
    text = re.sub(r"\s*₾\s*\d+(?:\.\d+)?(?:\s+\d+(?:\.\d+)?)?.*$", "", text)
    text = text.replace("ვრცლად", "").strip()
    return clean_text(text)


def build_description(parts: list[str], name: str, active_ingredient: str | None) -> str | None:
    cleaned: list[str] = []
    seen: set[str] = set()
    started = False
    stop_markers = {"მსგავსი პროდუქცია", "ინფორმაცია პროდუქცია", "დავიწყოთ მზადება წარმატებული მომავლისთვის!"}
    skip_exact = {
        "შესვლა",
        "რეგისტრაცია",
        "აღწერა",
        "ინფორმაცია",
        "შეფუთვები",
        "პროდუქცია დაემატა",
        "გამარჯობა",
    }

    for part in parts:
        text = normalize_space(part)
        if not text or text in seen or text in skip_exact:
            continue
        if any(marker in text for marker in stop_markers):
            break
        if not started:
            started = bool((name and name in text) or (active_ingredient and active_ingredient in text))
            if not started:
                continue
        if len(text) < 3 or text.startswith("+995") or "ვებ-გვერდზე რეგისტრაციით" in text:
            continue
        cleaned.append(text)
        seen.add(text)

    content = "\n".join(cleaned)
    return content[:8000] if content else None


def extract_usage_text(description: str | None) -> str | None:
    if not description:
        return None
    markers = ["გამოყენების რეგლამენტი", "ხარჯვის ნორმა", "დამუშავების პერიოდი", "ლოდინის პერიოდი"]
    lines = description.splitlines()
    selected = [line for line in lines if any(marker in line for marker in markers)]
    if selected:
        return "\n".join(selected)[:2500]
    match = re.search(r"(გამოყენების რეგლამენტი[:\s\S]{0,2500})", description)
    return match.group(1).strip() if match else None


def extract_target_text(description: str | None) -> str | None:
    if not description:
        return None
    keywords = (
        "მავნებლ",
        "დაავად",
        "ჭრაქ",
        "ნაცარ",
        "ქეც",
        "ფიტოფტოროზ",
        "ალტერნარიოზ",
        "ბუგრ",
        "ტკიპ",
        "თრიფს",
        "კოლორადოს",
        "სარეველ",
    )
    lines = [line for line in description.splitlines() if any(keyword in line for keyword in keywords)]
    return "\n".join(lines[:8])[:2500] if lines else None


def tags_for(category: str, subcategory: str, description: str | None) -> list[str]:
    tags = ["agronom", "product", category, subcategory]
    if description:
        for keyword in ["ინსექტიციდ", "ფუნგიციდ", "ჰერბიციდ", "სასუქ", "თესლი", "მავნებელ", "დაავად"]:
            if keyword in description:
                tags.append(keyword)
    return list(dict.fromkeys(tag for tag in tags if tag))


def parse_float(value: str | None) -> float | None:
    if not value:
        return None
    try:
        return float(value.replace(",", "."))
    except ValueError:
        return None


def price_from_title(title: str) -> float | None:
    match = re.search(r"₾\s*(\d+(?:[.,]\d+)?)", title or "")
    return parse_float(match.group(1)) if match else None


def readable_slug(value: str) -> str:
    text = urllib.parse.unquote(value)
    text = re.sub(r"^\d+-", "", text)
    text = text.replace("-", " ").replace("_", " ")
    return normalize_space(text)


def normalize_space(value: str | None) -> str:
    if not value:
        return ""
    text = unescape(value).replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def strip_fragment(url: str) -> str:
    parsed = urllib.parse.urlsplit(url)
    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, parsed.path, parsed.query, ""))


def dump_products(products: list[AgronomProduct], pretty: bool = False, output: str | None = None) -> None:
    payload = json.dumps([asdict(product) for product in products], ensure_ascii=False, indent=2 if pretty else None)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if output:
        Path(output).write_text(f"{payload}\n", encoding="utf-8")
    else:
        sys.stdout.write(f"{payload}\n")


def run_cli() -> int:
    parser = argparse.ArgumentParser(description="Scrape Agronom product records as JSON.")
    parser.add_argument("--limit", type=int, help="Maximum number of products to output.")
    parser.add_argument("--pretty", action="store_true", help="Pretty-print JSON.")
    parser.add_argument("--output", help="Write JSON to this UTF-8 file instead of stdout.")
    args = parser.parse_args()
    dump_products(scrape_products(limit=args.limit), pretty=args.pretty, output=args.output)
    return 0


if __name__ == "__main__":
    raise SystemExit(run_cli())
