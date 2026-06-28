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


USER_AGENT = "AGROSI hackathon article scraper/0.1 (+manual one-off run)"

AGRICULTURE_KEYWORDS = {
    "agriculture",
    "agricultural",
    "agro",
    "rural",
    "village",
    "farm",
    "farmer",
    "crop",
    "harvest",
    "livestock",
    "wine",
    "greenhouse",
    "export",
    "grant",
    "co-financing",
    "სოფლის",
    "მეურნეობა",
    "სასოფლო",
    "აგრო",
    "ფერმ",
    "მოსავალი",
    "რთველი",
    "ვენახ",
    "ღვინო",
    "ყურძენი",
    "კულტურა",
    "პირუტყვი",
    "მეცხოველეობა",
    "სათბურ",
    "სასუქ",
    "პესტიციდ",
    "გრანტ",
    "თანადაფინანს",
    "ექსპორტ",
}

SKIP_TEXT = {
    "facebook",
    "linkedin",
    "twitter",
    "youtube",
    "instagram",
    "share",
    "print",
    "search",
    "menu",
    "login",
    "register",
    "subscribe",
    "privacy",
    "terms",
    "მთავარი",
    "ძებნა",
    "მენიუ",
    "გაზიარება",
    "ბეჭდვა",
}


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
    content_type: str = "article"


@dataclass(frozen=True)
class LinkCandidate:
    title: str
    url: str


@dataclass(frozen=True)
class SourceConfig:
    source: str
    allowed_hosts: tuple[str, ...]
    seed_urls: tuple[str, ...]
    tags: tuple[str, ...]
    include_url_patterns: tuple[str, ...] = ()
    exclude_url_patterns: tuple[str, ...] = ()
    max_seed_links: int = 220
    trust_seed_links: bool = False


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
        href = dict(attrs).get("href")
        if not href:
            return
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
            self.links.append(LinkCandidate(title=title, url=strip_fragment(self._href)))
        self._href = None
        self._text_parts = []


class ArticleExtractor(HTMLParser):
    def __init__(self, base_url: str):
        super().__init__(convert_charrefs=True)
        self.base_url = base_url
        self.title: str | None = None
        self.description: str | None = None
        self.image_url: str | None = None
        self.published_at: str | None = None
        self.text_parts: list[str] = []
        self._skip_depth = 0
        self._title_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag = tag.lower()
        attrs_dict = dict(attrs)
        if tag in {"script", "style", "noscript", "svg", "nav", "footer"}:
            self._skip_depth += 1
            return

        if tag == "meta":
            name = (attrs_dict.get("name") or attrs_dict.get("property") or "").lower()
            content = attrs_dict.get("content")
            if not content:
                return
            if name in {"og:title", "twitter:title"} and not self.title:
                self.title = clean_text(content)
            elif name in {"description", "og:description", "twitter:description"} and not self.description:
                self.description = clean_text(content)
            elif name in {"og:image", "twitter:image"} and not self.image_url:
                self.image_url = urllib.parse.urljoin(self.base_url, content)
            elif name in {"article:published_time", "pubdate", "publishdate"} and not self.published_at:
                self.published_at = normalize_date(content)

        if tag == "time" and not self.published_at:
            value = attrs_dict.get("datetime")
            if value:
                self.published_at = normalize_date(value)

        if tag == "title" and not self.title:
            self._title_depth += 1
        elif tag == "h1" and not self.title:
            self._title_depth += 1

    def handle_data(self, data: str) -> None:
        if self._skip_depth:
            return
        text = clean_text(data)
        if not text:
            return
        if self._title_depth and not self.title:
            self.title = clean_title(text)
        self.text_parts.append(text)

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag in {"script", "style", "noscript", "svg", "nav", "footer"} and self._skip_depth:
            self._skip_depth -= 1
        if tag in {"title", "h1"} and self._title_depth:
            self._title_depth -= 1


def fetch_text(url: str, timeout: int = 20) -> str:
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


def scrape_source(config: SourceConfig, limit: int = 20) -> list[ScrapedArticle]:
    links = collect_candidate_links(config)
    articles: list[ScrapedArticle] = []
    seen_urls: set[str] = set()

    for link in links:
        if len(articles) >= limit:
            break
        if link.url in seen_urls:
            continue
        seen_urls.add(link.url)
        try:
            article = scrape_article(config, link)
        except (TimeoutError, urllib.error.URLError, UnicodeError, ValueError):
            continue
        if article:
            articles.append(article)

    return articles


def collect_candidate_links(config: SourceConfig) -> list[LinkCandidate]:
    candidates: list[LinkCandidate] = []
    seen: set[str] = set()

    for seed_url in config.seed_urls:
        try:
            html = fetch_text(seed_url)
        except (TimeoutError, urllib.error.URLError, UnicodeError):
            continue
        extractor = LinkExtractor(seed_url)
        extractor.feed(html)
        for link in extractor.links[: config.max_seed_links]:
            if link.url in seen:
                continue
            seen.add(link.url)
            if is_candidate(config, link):
                candidates.append(link)

    return candidates


def scrape_article(config: SourceConfig, link: LinkCandidate) -> ScrapedArticle | None:
    html = fetch_text(link.url)
    extracted = ArticleExtractor(link.url)
    extracted.feed(html)

    title = clean_title(extracted.title or link.title)
    content = build_content(extracted.text_parts)
    summary = extracted.description or summarize(content)
    combined = f"{title} {summary or ''} {content or ''}"
    if len(title) < 8 or not is_relevant_text(combined):
        return None

    return ScrapedArticle(
        source=config.source,
        title=title,
        url=link.url,
        summary=summary,
        content=content,
        image_url=extracted.image_url,
        published_at=extracted.published_at or extract_date(html) or extract_date(title),
        language=detect_language(link.url, combined),
        tags=list(config.tags),
    )


def is_candidate(config: SourceConfig, link: LinkCandidate) -> bool:
    parsed = urllib.parse.urlparse(link.url)
    host = parsed.netloc.lower()
    url = link.url.lower()
    title = (link.title or "").strip()
    if parsed.scheme not in {"http", "https"}:
        return False
    if not any(host == allowed or host.endswith(f".{allowed}") for allowed in config.allowed_hosts):
        return False
    if title.lower() in SKIP_TEXT or len(title) < 3:
        return False
    if any(re.search(pattern, url, re.I) for pattern in config.exclude_url_patterns):
        return False
    if config.include_url_patterns and not any(re.search(pattern, url, re.I) for pattern in config.include_url_patterns):
        return False
    return config.trust_seed_links or is_relevant_text(f"{title} {url}")


def is_relevant_text(value: str) -> bool:
    lowered = value.lower()
    return any(keyword in lowered for keyword in AGRICULTURE_KEYWORDS)


def clean_text(value: str | None) -> str | None:
    if not value:
        return None
    text = unescape(value)
    text = re.sub(r"\s+", " ", text).strip()
    return text or None


def clean_title(value: str | None) -> str:
    text = clean_text(value) or ""
    text = re.sub(r"\s*[-|]\s*(BM\.GE|BPN\.GE|Forbes\.ge|Commersant\.ge|MEPA|RDA).*$", "", text, flags=re.I)
    return text.strip()


def build_content(parts: list[str], max_chars: int = 5000) -> str | None:
    cleaned: list[str] = []
    seen: set[str] = set()
    for part in parts:
        text = clean_text(part)
        if not text or len(text) < 35:
            continue
        if text.lower() in SKIP_TEXT or text in seen:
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


def normalize_date(value: str | None) -> str | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).date().isoformat()
    except ValueError:
        return extract_date(value)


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


def detect_language(url: str, text: str) -> str:
    if "/en/" in url.lower() or "/en" in urllib.parse.urlparse(url).path.lower().split("/"):
        return "en"
    return "ka" if re.search(r"[ა-ჰ]", text) else "en"


def strip_fragment(url: str) -> str:
    parsed = urllib.parse.urlsplit(url)
    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, parsed.path, parsed.query, ""))


def dump_articles(articles: list[ScrapedArticle], pretty: bool = False, output: str | None = None) -> None:
    payload = json.dumps([asdict(article) for article in articles], ensure_ascii=False, indent=2 if pretty else None)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if output:
        Path(output).write_text(f"{payload}\n", encoding="utf-8")
    else:
        sys.stdout.write(f"{payload}\n")


def run_cli(config: SourceConfig) -> int:
    parser = argparse.ArgumentParser(description=f"Scrape {config.source} agriculture-related articles as JSON.")
    parser.add_argument("--limit", type=int, default=20, help="Maximum number of records to output.")
    parser.add_argument("--pretty", action="store_true", help="Pretty-print JSON.")
    parser.add_argument("--output", help="Write JSON to this UTF-8 file instead of stdout.")
    args = parser.parse_args()
    dump_articles(scrape_source(config, limit=args.limit), pretty=args.pretty, output=args.output)
    return 0
