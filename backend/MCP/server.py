from mcp.server.fastmcp import FastMCP
import json
import re
import sys
import html
from pathlib import Path
from urllib.parse import urlparse
from dotenv import load_dotenv
from ddgs import DDGS
import httpx

"""
AGROSI MCP TOOL SERVER
What it does: Exposes a set of tools the AI agents can explicitly choose to call.
Why we did it this way: MCP (Model Context Protocol) lets the agent decide when it needs
more information rather than blindly injecting data. Tools are exposed for web search
(live agricultural news/advice), weather forecasts, land environment profiles (soil and
recent climate), region database lookup (structured regional data stored in PostgreSQL),
and product search (the Agronom product catalog).

Transport: stdio — launched as a subprocess by the MCP client in executor.py.
"""

BACKEND_ROOT = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_ROOT.parent
load_dotenv(PROJECT_ROOT / ".env")
load_dotenv(BACKEND_ROOT / ".env")

mcp = FastMCP("AGROSITools")


_USER_AGENT = (
    "Mozilla/5.0 (compatible; AGROSIbot/1.0; +https://agrosi.app) "
    "AppleWebKit/537.36 Chrome/126 Safari/537.36"
)
_BLOCKED_SEARCH_DOMAINS = (
    "tiktok.com",
    "facebook.com",
    "instagram.com",
    "youtube.com",
    "youtu.be",
    "pinterest.",
    "x.com",
    "twitter.com",
    "reddit.com",
)


def _clean_page_text(raw_html: str, limit: int = 1400) -> str:
    text = re.sub(r"(?is)<(script|style|noscript|svg|iframe).*?>.*?</\1>", " ", raw_html)
    text = re.sub(r"(?is)<(nav|footer|header|form|aside).*?>.*?</\1>", " ", text)
    text = re.sub(r"(?s)<[^>]+>", " ", text)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= limit:
        return text
    return text[:limit].rsplit(" ", 1)[0] + "..."


def _is_fetchable_url(url: str) -> bool:
    lowered = (url or "").lower()
    return lowered.startswith(("http://", "https://")) and not lowered.endswith(
        (".pdf", ".jpg", ".jpeg", ".png", ".webp", ".gif", ".zip")
    )


def _is_allowed_search_url(url: str) -> bool:
    host = urlparse(url or "").netloc.lower()
    return bool(host) and not any(blocked in host for blocked in _BLOCKED_SEARCH_DOMAINS)


async def _fetch_page_excerpt(client: httpx.AsyncClient, url: str) -> str:
    if not _is_fetchable_url(url):
        return ""
    try:
        response = await client.get(url)
        response.raise_for_status()
    except httpx.HTTPError:
        return ""
    content_type = response.headers.get("content-type", "").lower()
    if "html" not in content_type and "text" not in content_type:
        return ""
    return _clean_page_text(response.text)


@mcp.tool()
async def web_search(keyword: str, max_results: int = 4) -> str:
    """
    Searches the web and returns titles, URLs, and text snippets for the top results.

    USE CASE: Find live agricultural news, plant disease outbreaks, weather advisories, 
    or treatment methods that may not be in the database yet.

    PARAMETERS:
        - keyword | required | The search query string (English or Georgian).
        - max_results | default: 4 | Number of search results to retrieve.

    TAGS: [search, web, internet, agriculture]
    """
    final_outputs = []
    try:
        with DDGS() as ddgs:
            raw_results = list(ddgs.text(keyword, max_results=max_results + 3))

        async with httpx.AsyncClient(
            timeout=8.0,
            follow_redirects=True,
            headers={"User-Agent": _USER_AGENT, "Accept-Language": "ka,en;q=0.8"},
        ) as client:
            for r in raw_results:
                url = r.get("href", "")
                if not _is_allowed_search_url(url):
                    continue
                title = r.get("title", "No title")
                snippet = r.get("body", "No content available.")
                excerpt = await _fetch_page_excerpt(client, url)
                content = excerpt or snippet
                if not content:
                    continue
                final_outputs.append(
                    f"SOURCE: {title}\nURL: {url}\nSNIPPET: {snippet}\nPAGE_EXCERPT: {content}"
                )
                if len(final_outputs) >= max_results:
                    break
    except Exception as e:
        return f"Web search error: {str(e)}"
    return "\n\n".join(final_outputs) if final_outputs else "No results found."


@mcp.tool()
async def query_region_database(region: str) -> str:
    """
    Looks up detailed agricultural data for a specific Georgian region from the database.

    USE CASE: Call this when the user asks about or mentions a specific Georgian region, 
    or when you need localized soil, climate, or crop data to give accurate advice.

    PARAMETERS:
        - region | required | The region name. Accepts English or Georgian input.
          Supported regions:
            Abkhazia (აფხაზეთი)
            Racha-Lechkhumi and Kvemo Svaneti (რაჭა-ლეჩხუმი და ქვემო სვანეთი)
            Samegrelo-Zemo Svaneti (სამეგრელო-ზემო სვანეთი)
            Imereti (იმერეთი)
            Guria (გურია)
            Adjara (აჭარა)
            Samtskhe-Javakheti (სამცხე-ჯავახეთი)
            Shida Kartli (შიდა ქართლი)
            Mtskheta-Mtianeti (მცხეთა-მთიანეთი)
            Tbilisi (თბილისი)
            Kvemo Kartli (ქვემო ქართლი)
            Kakheti (კახეთი)

    TAGS: [database, regions, georgia, agriculture, soil, climate]
    """
    root = str(Path(__file__).resolve().parent.parent)
    if root not in sys.path:
        sys.path.insert(0, root)

    from database.database import AsyncSessionLocal
    from database.crud import get_region_data

    try:
        async with AsyncSessionLocal() as db:
            result = await get_region_data(db, region.strip())
            if result:
                return (
                    f"Region: {result.name_en} ({result.name_ka})\n"
                    f"Climate: {result.climate}\n"
                    f"Soil Types: {result.soil_types}\n"
                    f"Avg Temperature (°C): {result.avg_temp_c}\n"
                    f"Annual Rainfall (mm): {result.annual_rainfall_mm}\n"
                    f"Primary Crops: {result.primary_crops}\n"
                    f"Agricultural Notes: {result.agricultural_notes}\n"
                    f"Common Risks: {result.common_risks}"
                )
            return f"No database record found for region: '{region}'."
    except Exception as e:
        return f"Database lookup error: {str(e)}"


@mcp.tool()
async def product_search(keywords: str) -> str:
    """
    Searches the AGROSI product catalog (Agronom.ge) for pesticides, fungicides, fertilizers,
    seeds, and other agricultural products.

    USE CASE: Call when you need to recommend specific real products for treating a plant
    disease, pest problem, or nutrient deficiency. Searches across product names, active
    ingredients, target pests/diseases, descriptions, and usage instructions.

    PARAMETERS:
        - keywords | required | Search keywords (Georgian or English). Separate multiple
          keywords with commas, spaces, or semicolons. Examples:
          "ჭრაქი" (powdery mildew), "ბუგრები" (aphids), "thiamethoxam", "fungicidi pomidoristvis"

    SAFETY: Products should be presented as "possible matches / may help" suggestions.
    Always advise the user to follow product label instructions, dosage, waiting period,
    and consult an agronomist if unsure.

    TAGS: [products, catalog, agronom, pesticide, fungicide, fertilizer, seeds]
    """
    root = str(Path(__file__).resolve().parent.parent)
    if root not in sys.path:
        sys.path.insert(0, root)

    from database.database import AsyncSessionLocal
    from services.product_search import search_products_for_chat

    try:
        async with AsyncSessionLocal() as db:
            cards, llm_text = await search_products_for_chat(db, keywords)
            return json.dumps(
                {
                    "llm_text": llm_text,
                    "products": [card.model_dump() for card in cards],
                },
                ensure_ascii=False,
            )
    except Exception as e:
        return f"Product search error: {str(e)}"


@mcp.tool()
async def get_weather_forecast(
    latitude: float | None = None,
    longitude: float | None = None,
    location: str | None = None,
    forecast_days: int = 5,
) -> str:
    """
    Fetches live current weather and a short forecast for a Georgian land or location.

    USE CASE: Call when the user asks about today's weather, rain, irrigation, spraying,
    wind, frost, heat stress, or whether a weather-sensitive farm action is safe.

    PARAMETERS:
        - latitude / longitude | preferred | Exact land coordinates from USER CONTEXT.
        - location | optional | Land name, village, municipality, or region. Used for display
          and as a Georgian geocoding fallback if coordinates are not provided.
        - forecast_days | default: 5 | Number of forecast days, clamped to 1..7.

    TAGS: [weather, forecast, land, irrigation, spraying, frost, rain]
    """
    root = str(Path(__file__).resolve().parent.parent)
    if root not in sys.path:
        sys.path.insert(0, root)

    from services.weather import fetch_weather_forecast, format_weather_for_llm

    try:
        payload = await fetch_weather_forecast(
            latitude=latitude,
            longitude=longitude,
            location=location,
            forecast_days=forecast_days,
        )
        return format_weather_for_llm(payload)
    except Exception as e:
        return f"Weather lookup error: {str(e)}"


@mcp.tool()
async def get_land_environment_profile(
    latitude: float,
    longitude: float,
    location: str | None = None,
) -> str:
    """
    Fetches recent climate history and soil data for a specific land.

    USE CASE: Call when the user asks about soil pH/texture, recent moisture, recent
    rainfall history, climate stress, crop suitability, or land-specific growing conditions.
    Use get_weather_forecast instead for today's live forecast.

    PARAMETERS:
        - latitude / longitude | required | Exact land coordinates from USER CONTEXT.
        - location | optional | Land name or location label for display.

    TAGS: [soil, environment, climate-history, land, suitability, moisture]
    """
    root = str(Path(__file__).resolve().parent.parent)
    if root not in sys.path:
        sys.path.insert(0, root)

    from services.land_environment import (
        fetch_land_environment_profile,
        format_land_environment_for_llm,
    )

    try:
        profile = await fetch_land_environment_profile(
            latitude=latitude,
            longitude=longitude,
            location=location,
        )
        return format_land_environment_for_llm(profile)
    except Exception as e:
        return f"Land environment lookup error: {str(e)}"


if __name__ == "__main__":
    mcp.run()
