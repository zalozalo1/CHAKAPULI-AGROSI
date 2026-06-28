from __future__ import annotations

import argparse
import urllib.error

from .common import LinkCandidate, SourceConfig, dump_articles, scrape_article


CONFIG = SourceConfig(
    source="Commersant",
    allowed_hosts=("commersant.ge",),
    seed_urls=(),
    tags=("agriculture", "business", "economy"),
)

# Commersant's HTML search route is not reliable for direct scraping, so this
# one-off hackathon scraper uses relevant article URLs as seeds.
ARTICLE_URLS = (
    "https://commersant.ge/news/economic/soflis-meurneoba-dghes-fermerebis-mtavari-gamotsvevebi-da-seqtoris-molodinebi",
    "https://commersant.ge/news/economic/soflis-meurneoba-saqartvelos-ekonomikis-ert-erti-umtavresi-sayrdenia-irakli-kobakhidze",
    "https://commersant.ge/news/economic/biznes-soflis-meurneoba-shinameurneobaze-8-jer-met-dovlats-qmnis-khanishvili-seqtoris-transformatsiis-dinamikaze-bmge",
    "https://commersant.ge/news/economic/soflis-ganvitarebis-saagentos-khelshetsyobit-akhmetis-munitsipalitetis-sofel-ozhioshi-akhali-sasatbure-meurneoba-sheiqmna",
    "https://commersant.ge/news/economic/soflis-meurneobashi-umtavresi-gamotsveva-tsodnastan-ertad-dghes-aris-mushakheli",
    "https://commersant.ge/news/economic/vertikaluri-fermebis-meurneoba-msoflioshi-2030-tslistvis-shvidjer-gaizrdeba",
    "https://commersant.ge/news/economic/saqartvelos-ekonomika-2025-tsels-75-it-gaizarda",
    "https://commersant.ge/news/economic/2025-tslis-meore-kvartalshi-saqartvelos-realuri-mshp-tsliurad-73-it-gaizarda-saqstati",
    "https://commersant.ge/news/economic/tbilisi-qveynis-mtliani-shida-produqtis-531-s-qmnis",
    "https://commersant.ge/news/economic/saqartvelos-ekonomikis-527-tbilisze-modis",
    "https://commersant.ge/news/economic/2023-tsels-saqartvelos-ekonomika-11-it-gaizarda",
    "https://commersant.ge/news/economic/savachro-ekonomikuri-urtiertobebi-rats-irantan-gvaqvs-ar-aris-imdenad-mnishvnelovani-rom-iq-ganvitarebulma-movlenebma-raime-sakhis-uaryofiti-gavlena-moakhdinos-saqartvelos-ekonomikaze",
    "https://commersant.ge/news/society/solomon-pavliashvilma-saertashoriso-konferentsia-organuli-soflis-meurneoba-da-agroekologia-gakhsna",
    "https://commersant.ge/news/society/tsels-heqtarze-khorblis-mosavlianobis-machvenebeli-rekorduli-iqneba-otar-shamugia",
    "https://commersant.ge/news/busuness/khorblis-datesvidan-mosavlis-aghebamde-interviu-fermer-zezva-obgaidzestan",
    "https://commersant.ge/news/society/dzalian-miyvars-chemi-saqme-da-kmayofili-var-rom-tsamovitsye-rogoria-nodar-gorgadzis-didi-shemodgoma",
    "https://commersant.ge/news/busuness/nergebze-motkhovna-tslidan-tslamde-ormagdeba-tyviavis-sanerge-meurneoba",
    "https://commersant.ge/news/busuness/istvan-nagim-kavkasus-organik-frutsis-satsarmo-daatvaliera",
    "https://commersant.ge/news/society/tkhilis-industriul-baghshi-mosavlianoba-25-3-tonaa-otar-shamugia",
)


def scrape_source(limit: int = 20):
    articles = []
    seen: set[str] = set()
    for url in ARTICLE_URLS:
        if len(articles) >= limit:
            break
        if url in seen:
            continue
        seen.add(url)
        try:
            article = scrape_article(CONFIG, LinkCandidate(title="", url=url))
        except (TimeoutError, urllib.error.URLError, UnicodeError, ValueError):
            continue
        if article:
            articles.append(article)
    return articles


def run_cli() -> int:
    parser = argparse.ArgumentParser(description="Scrape selected Commersant agriculture-related articles as JSON.")
    parser.add_argument("--limit", type=int, default=20, help="Maximum number of records to output.")
    parser.add_argument("--pretty", action="store_true", help="Pretty-print JSON.")
    parser.add_argument("--output", help="Write JSON to this UTF-8 file instead of stdout.")
    args = parser.parse_args()
    dump_articles(scrape_source(limit=args.limit), pretty=args.pretty, output=args.output)
    return 0


if __name__ == "__main__":
    raise SystemExit(run_cli())
