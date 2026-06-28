from __future__ import annotations

from .common import SourceConfig, run_cli


CONFIG = SourceConfig(
    source="RDA",
    allowed_hosts=("rda.gov.ge",),
    seed_urls=(
        "https://www.rda.gov.ge/en/articles/news",
        "https://www.rda.gov.ge/en/articles/news?page=2",
        "https://www.rda.gov.ge/ka/articles/news",
        "https://www.rda.gov.ge/ka/articles/news?page=2",
    ),
    tags=("agriculture", "rural-development", "state-programs"),
    include_url_patterns=(r"/articles/news/", r"/ka/articles/news", r"/en/articles/news"),
    exclude_url_patterns=(r"/page/", r"/contact", r"/about"),
    trust_seed_links=True,
)


if __name__ == "__main__":
    raise SystemExit(run_cli(CONFIG))
