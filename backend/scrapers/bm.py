from __future__ import annotations

from .common import SourceConfig, run_cli


CONFIG = SourceConfig(
    source="BM.ge",
    allowed_hosts=("bm.ge",),
    seed_urls=(
        "https://bm.ge/tag/soflis-meurneoba",
        "https://bm.ge/news",
        "https://bm.ge/ka/search?query=%E1%83%A1%E1%83%9D%E1%83%A4%E1%83%9A%E1%83%98%E1%83%A1%20%E1%83%9B%E1%83%94%E1%83%A3%E1%83%A0%E1%83%9C%E1%83%94%E1%83%9D%E1%83%91%E1%83%90",
    ),
    tags=("agriculture", "business", "market"),
    include_url_patterns=(r"/news/", r"/ka/news/", r"/tag/soflis-meurneoba"),
    exclude_url_patterns=(r"/video", r"/photo", r"/advertising", r"/about"),
)


if __name__ == "__main__":
    raise SystemExit(run_cli(CONFIG))

