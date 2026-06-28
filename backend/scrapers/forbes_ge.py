from __future__ import annotations

from .common import SourceConfig, run_cli


CONFIG = SourceConfig(
    source="Forbes Georgia",
    allowed_hosts=("forbes.ge", "www.forbes.ge"),
    seed_urls=(
        "https://forbes.ge/",
        "https://forbes.ge/?s=%E1%83%A1%E1%83%9D%E1%83%A4%E1%83%9A%E1%83%98%E1%83%A1+%E1%83%9B%E1%83%94%E1%83%A3%E1%83%A0%E1%83%9C%E1%83%94%E1%83%9D%E1%83%91%E1%83%90",
        "https://forbes.ge/?s=%E1%83%A4%E1%83%94%E1%83%A0%E1%83%9B%E1%83%94%E1%83%A0%E1%83%98",
    ),
    tags=("agriculture", "business", "analysis"),
    include_url_patterns=(),
    exclude_url_patterns=(r"/author/", r"/tag/", r"/category/", r"/about", r"/contact"),
)


if __name__ == "__main__":
    raise SystemExit(run_cli(CONFIG))
