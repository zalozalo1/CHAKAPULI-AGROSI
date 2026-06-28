"""One-off Geostat agriculture scraper.

Run from the backend container or backend directory:
    python -m scrapers.geostat --limit 20

This scraper only prints normalized JSON records. It does not save anything to
the database; persistence can be added after we agree on the article schema.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import asdict, dataclass
from datetime import datetime
from html import unescape
from html.parser import HTMLParser
from pathlib import Path
from typing import Iterable


SOURCE_NAME = "Geostat"
BASE_URL = "https://www.geostat.ge"
USER_AGENT = "AGROSI hackathon article scraper/0.1 (+manual one-off run)"

SEED_URLS = [
    "https://www.geostat.ge/ka/modules/categories/196/soflis-meurneoba",
    "https://www.geostat.ge/en/modules/categories/196/agriculture",
]

AGRICULTURE_KEYWORDS = {
    "agriculture",
    "agricultural",
    "rural",
    "farm",
    "farmer",
    "crop",
    "harvest",
    "livestock",
    "სოფლის",
    "მეურნეობა",
    "სასოფლო",
    "ფერმ",
    "მოსავალი",
    "კულტურა",
    "პირუტყვი",
    "მეცხოველეობა",
    "მემცენარეობა",
    "soflis",
    "meurneob",
    "sasoflo",
    "sameurneo",
    "kulturebis",
    "mosavlianoba",
    "pirutyvis",
    "mecxoveleobis",
    "sasuqebi",
    "pesticidebi",
    "nakeli",
}

GENERIC_LINK_TITLES = {"xls", "xlsx", "csv", "pdf", "download", "csv download"}
MEDIA_EXTENSIONS = (".pdf", ".xls", ".xlsx", ".csv")


@dataclass(frozen=True)
class ScrapedArticle:
    source: str
    title: str
    url: str
    summary: str | None
    content: str | None
    image_url: str | None
    published_at: str | None
    language: str
    tags: list[str]


@dataclass(frozen=True)
class LinkCandidate:
    title: str
    url: str


class LinkExtractor(HTMLParser):
    def __init__(self, base_url: str):
        super().__init__(convert_charrefs=True)
        self.base_url = base_url
        self.links: list[LinkCandidate] = []
        self._href: str | None = None
        self._text_parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() != "a":
            return
        attrs_dict = dict(attrs)
        href = attrs_dict.get("href")
        if href:
            self._href = urllib.parse.urljoin(self.base_url, href)
            self._text_parts = []

    def handle_data(self, data: str) -> None:
        if self._href:
            self._text_parts.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() != "a" or not self._href:
            return
        title = clean_text(" ".join(self._text_parts))
        if title:
            self.links.append(LinkCandidate(title=title, url=self._href))
        self._href = None
        self._text_parts = []


class PageTextExtractor(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title: str | None = None
        self.description: str | None = None
        self.image_url: str | None = None
        self.text_parts: list[str] = []
        self._skip_depth = 0
        self._title_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag = tag.lower()
        attrs_dict = dict(attrs)
        if tag in {"script", "style", "noscript", "svg"}:
            self._skip_depth += 1
            return

        if tag == "meta":
            name = (attrs_dict.get("name") or attrs_dict.get("property") or "").lower()
            content = attrs_dict.get("content")
            if content and name in {"description", "og:description"} and not self.description:
                self.description = clean_text(content)
            if content and name == "og:image" and not self.image_url:
                self.image_url = urllib.parse.urljoin(BASE_URL, content)

        if tag in {"h1", "h2"} and not self.title:
            self._title_depth += 1

    def handle_data(self, data: str) -> None:
        if self._skip_depth:
            return
        text = clean_text(data)
        if not text:
            return
        if self._title_depth and not self.title:
            self.title = text
        self.text_parts.append(text)

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag in {"script", "style", "noscript", "svg"} and self._skip_depth:
            self._skip_depth -= 1
        if tag in {"h1", "h2"} and self._title_depth:
            self._title_depth -= 1


def fetch_text(url: str, timeout: int = 15) -> str:
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "ka,en;q=0.8",
        },
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        raw = response.read()
        encoding = response.headers.get_content_charset() or "utf-8"
        return raw.decode(encoding, errors="replace")


def scrape_geostat(limit: int = 25, seeds: Iterable[str] = SEED_URLS) -> list[ScrapedArticle]:
    links = collect_candidate_links(seeds)
    articles: list[ScrapedArticle] = []
    seen_urls: set[str] = set()

    for link in links:
        if len(articles) >= limit:
            break
        if link.url in seen_urls:
            continue
        seen_urls.add(link.url)

        try:
            article = scrape_candidate(link)
        except (TimeoutError, urllib.error.URLError, UnicodeError, ValueError):
            continue

        if article:
            articles.append(article)

    return articles


def collect_candidate_links(seeds: Iterable[str]) -> list[LinkCandidate]:
    candidates: list[LinkCandidate] = []
    seen: set[str] = set()

    for seed_url in seeds:
        try:
            html = fetch_text(seed_url)
        except (TimeoutError, urllib.error.URLError, UnicodeError):
            continue

        seed_is_agriculture = "/categories/196" in seed_url or "/categories/70" in seed_url
        extractor = LinkExtractor(seed_url)
        extractor.feed(html)
        for link in extractor.links:
            normalized = strip_fragment(link.url)
            if normalized in seen:
                continue
            seen.add(normalized)
            if (seed_is_agriculture and is_media_url(normalized)) or is_relevant_link(link):
                candidates.append(LinkCandidate(title=link.title, url=normalized))

    return candidates


def scrape_candidate(link: LinkCandidate) -> ScrapedArticle | None:
    language = detect_language(link.url, link.title)
    if is_media_url(link.url):
        title = title_from_media_url(link.url) or link.title
        return ScrapedArticle(
            source=SOURCE_NAME,
            title=title,
            url=link.url,
            summary=f"Official Geostat agriculture-related dataset: {title}.",
            content=None,
            image_url=None,
            published_at=extract_date(link.url + " " + link.title),
            language=language,
            tags=["agriculture", "statistics", "geostat"],
        )

    html = fetch_text(link.url)
    page = PageTextExtractor()
    page.feed(html)

    title = page.title or link.title
    content = build_content(page.text_parts)
    summary = page.description or summarize(content)
    if not is_relevant_text(f"{title} {summary or ''} {content or ''}"):
        return None

    return ScrapedArticle(
        source=SOURCE_NAME,
        title=title,
        url=link.url,
        summary=summary,
        content=content,
        image_url=page.image_url,
        published_at=extract_date(html) or extract_date(link.url + " " + title),
        language=language,
        tags=["agriculture", "statistics", "geostat"],
    )


def is_relevant_link(link: LinkCandidate) -> bool:
    url = link.url.lower()
    if url.startswith(("javascript:", "mailto:", "tel:")):
        return False
    host = urllib.parse.urlparse(url).netloc.lower()
    text = f"{link.title} {url}".lower()
    if not (host == "geostat.ge" or host.endswith(".geostat.ge")):
        return False

    if is_media_url(url):
        return is_relevant_text(text)

    if "/single-news/" in url:
        return is_relevant_text(text)

    return False


def is_relevant_text(value: str) -> bool:
    lowered = value.lower()
    return any(keyword in lowered for keyword in AGRICULTURE_KEYWORDS)


def clean_text(value: str | None) -> str | None:
    if not value:
        return None
    text = unescape(value)
    text = re.sub(r"\s+", " ", text).strip()
    return text or None


def build_content(parts: list[str], max_chars: int = 8000) -> str | None:
    ignored = {"geostat", "english", "ქართული", "search", "menu"}
    cleaned: list[str] = []
    seen: set[str] = set()
    for part in parts:
        text = clean_text(part)
        if not text or len(text) < 25 or text.lower() in ignored or text in seen:
            continue
        cleaned.append(text)
        seen.add(text)

    content = "\n".join(cleaned)
    return content[:max_chars] if content else None


def summarize(content: str | None, max_chars: int = 420) -> str | None:
    if not content:
        return None
    first = clean_text(content.split("\n", 1)[0])
    if not first:
        return None
    return first[:max_chars].rstrip()


def extract_date(value: str) -> str | None:
    patterns = [
        r"\b(20\d{2})[-./](0?[1-9]|1[0-2])[-./](0?[1-9]|[12]\d|3[01])\b",
        r"\b(0?[1-9]|[12]\d|3[01])[-./](0?[1-9]|1[0-2])[-./](20\d{2})\b",
    ]
    for pattern in patterns:
        match = re.search(pattern, value)
        if not match:
            continue
        groups = match.groups()
        if len(groups[0]) == 4:
            year, month, day = int(groups[0]), int(groups[1]), int(groups[2])
        else:
            day, month, year = int(groups[0]), int(groups[1]), int(groups[2])
        try:
            return datetime(year, month, day).date().isoformat()
        except ValueError:
            continue
    return None


def detect_language(url: str, title: str) -> str:
    path = urllib.parse.urlparse(url).path.upper()
    if "_GEO" in path:
        return "ka"
    if "_ENG" in path:
        return "en"
    if "/en/" in url:
        return "en"
    if "/ka/" in url:
        return "ka"
    return "ka" if re.search(r"[ა-ჰ]", title) else "en"


def is_pdf_url(url: str) -> bool:
    return urllib.parse.urlparse(url).path.lower().endswith(".pdf")


def is_media_url(url: str) -> bool:
    return urllib.parse.urlparse(url).path.lower().endswith(MEDIA_EXTENSIONS)


def title_from_media_url(url: str) -> str | None:
    path = urllib.parse.urlparse(url).path
    filename = urllib.parse.unquote(path.rsplit("/", 1)[-1])
    filename = re.sub(r"\.(pdf|xls|xlsx|csv)$", "", filename, flags=re.IGNORECASE)
    filename = re.sub(r"^\d+\.", "", filename)
    filename = re.sub(r"_(GEO|ENG|KA|EN)$", "", filename, flags=re.IGNORECASE)
    filename = filename.replace("_", " ").replace("-", " ")
    filename = re.sub(r"\s+", " ", filename).strip()
    return filename or None


def strip_fragment(url: str) -> str:
    parsed = urllib.parse.urlsplit(url)
    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, parsed.path, parsed.query, ""))


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(description="Scrape Geostat agriculture-related records as JSON.")
    parser.add_argument("--limit", type=int, default=25, help="Maximum number of records to output.")
    parser.add_argument("--pretty", action="store_true", help="Pretty-print JSON.")
    parser.add_argument("--output", help="Write JSON to this UTF-8 file instead of stdout.")
    args = parser.parse_args()

    articles = scrape_geostat(limit=args.limit)
    payload = json.dumps(
        [asdict(article) for article in articles],
        ensure_ascii=False,
        indent=2 if args.pretty else None,
    )
    if args.output:
        Path(args.output).write_text(f"{payload}\n", encoding="utf-8")
    else:
        sys.stdout.write(f"{payload}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
