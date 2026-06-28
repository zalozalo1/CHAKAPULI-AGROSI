from __future__ import annotations

from .common import SourceConfig, run_cli


CONFIG = SourceConfig(
    source="MEPA",
    allowed_hosts=("mepa.gov.ge",),
    seed_urls=(
        "https://mepa.gov.ge/Ge/NewsByDate",
        "https://mepa.gov.ge/Ge/News/NewsPartial?date=&page=2&pageSize=7",
        "https://mepa.gov.ge/Ge/News/NewsPartial?date=&page=3&pageSize=7",
        "https://mepa.gov.ge/Ge/News/NewsPartial?date=&page=4&pageSize=7",
        "https://mepa.gov.ge/En/NewsByDate",
        "https://mepa.gov.ge/En/News/NewsPartial?date=&page=2&pageSize=7",
        "https://mepa.gov.ge/En/News/NewsPartial?date=&page=3&pageSize=7",
    ),
    tags=("agriculture", "ministry", "policy"),
    include_url_patterns=(r"/(Ge|En)/News/Details/\d+",),
    exclude_url_patterns=(r"/Contact", r"/About", r"/Gallery"),
    trust_seed_links=True,
)


if __name__ == "__main__":
    raise SystemExit(run_cli(CONFIG))
