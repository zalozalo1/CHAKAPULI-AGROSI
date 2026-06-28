from __future__ import annotations

import argparse
import json
import re
import urllib.parse
import urllib.request
from html import unescape
from html.parser import HTMLParser

from .common import (
    ScrapedArticle,
    clean_text,
    dump_articles,
    is_relevant_text,
    normalize_date,
    summarize,
)


SOURCE = "BPN"
BASE_URL = "https://www.bpn.ge"
TAGS = ("agriculture", "business", "economy")
SEARCH_TERMS = (
    "ფერმერი",
    "სოფლის მეურნეობა",
    "აგრო",
    "მოსავალი",
    "რთველი",
    "ღვინო",
    "სათბური",
)


class TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []

    def handle_data(self, data: str) -> None:
        text = clean_text(data)
        if text:
            self.parts.append(text)


def scrape_source(limit: int = 20) -> list[ScrapedArticle]:
    articles: list[ScrapedArticle] = []
    seen_ids: set[int] = set()

    for term in SEARCH_TERMS:
        for page in range(1, 4):
            if len(articles) >= limit:
                return articles
            payload = fetch_json("/api/search/", {"page": page, "q": term})
            for item in payload.get("results", []):
                article_id = item.get("id")
                if not article_id or article_id in seen_ids:
                    continue
                seen_ids.add(article_id)
                article = build_article(item)
                if article:
                    articles.append(article)
                    if len(articles) >= limit:
                        return articles

    return articles


def build_article(item: dict) -> ScrapedArticle | None:
    detail = fetch_json(f"/api/article/{item['id']}/")
    title = clean_text(detail.get("title") or item.get("title")) or ""
    content = html_to_text(detail.get("fulltext") or "")
    intro = html_to_text(detail.get("introtext") or item.get("introtext") or "")
    summary = clean_text(intro) or summarize(content)
    combined = f"{title} {summary or ''} {content or ''}"
    if len(title) < 8 or not is_relevant_text(combined):
        return None

    url = urllib.parse.urljoin(BASE_URL, detail.get("url") or item.get("url") or "")
    image_url = detail.get("image") or item.get("image")
    if image_url:
        image_url = urllib.parse.urljoin(BASE_URL, image_url)

    return ScrapedArticle(
        source=SOURCE,
        title=title,
        url=url,
        summary=summary,
        content=content,
        image_url=image_url,
        published_at=normalize_date(detail.get("publish_up_std") or item.get("publish_up_std") or item.get("publish_up")),
        language="ka",
        tags=list(TAGS),
    )


def fetch_json(path: str, query: dict[str, object] | None = None) -> dict:
    url = urllib.parse.urljoin(BASE_URL, path)
    if query:
        url = f"{url}?{urllib.parse.urlencode(query)}"
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": "AGROSI hackathon article scraper/0.1 (+manual one-off run)",
            "Accept": "application/json,text/plain,*/*",
        },
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        return json.loads(response.read().decode(response.headers.get_content_charset() or "utf-8", errors="replace"))


def html_to_text(value: str | None) -> str | None:
    if not value:
        return None
    parser = TextExtractor()
    parser.feed(unescape(value))
    cleaned: list[str] = []
    seen: set[str] = set()
    for part in parser.parts:
        text = clean_text(re.sub(r"\s+", " ", part))
        if not text or text in seen:
            continue
        cleaned.append(text)
        seen.add(text)
    content = "\n".join(cleaned)
    return content[:5000] if content else None


def run_cli() -> int:
    parser = argparse.ArgumentParser(description="Scrape BPN agriculture-related articles as JSON.")
    parser.add_argument("--limit", type=int, default=20, help="Maximum number of records to output.")
    parser.add_argument("--pretty", action="store_true", help="Pretty-print JSON.")
    parser.add_argument("--output", help="Write JSON to this UTF-8 file instead of stdout.")
    args = parser.parse_args()
    dump_articles(scrape_source(limit=args.limit), pretty=args.pretty, output=args.output)
    return 0


if __name__ == "__main__":
    raise SystemExit(run_cli())
