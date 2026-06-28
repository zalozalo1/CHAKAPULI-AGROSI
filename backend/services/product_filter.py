"""
PRODUCT RELEVANCE GATE
What it does: Filters catalog products down to ones that can plausibly TREAT the diagnosed
problem, before they are ever shown to the user.

Why we did it this way: the catalog is searched by keyword overlap (ILIKE across name,
target, ingredient, description...). That alone surfaces products that share a word with the
diagnosis but do nothing for it — e.g. an *insecticide* or an *NPK fertilizer* matched for a
*bacterial* disease because both mention "potato". The user then taps a recommended card and
the agent has to walk it back ("that's an insecticide, it won't help your bacterial disease").

This module classifies the diagnosis into a treatment class and keeps only products whose
catalog subcategory can act on that class. When nothing qualifies it returns an empty list, so
the caller simply shows nothing — never a wrong product, and never a "no match / search failed"
message to the user.
"""

from __future__ import annotations

from typing import Any, Iterable

# --- Treatment problem classes -------------------------------------------------------------
INSECT = "insect"
MITE = "mite"
FUNGAL = "fungal"
BACTERIAL = "bacterial"
VIRAL = "viral"
NUTRIENT = "nutrient"
WEED = "weed"
UNKNOWN = "unknown"

# Catalog subcategories (Agronom.ge transliterations) that can act on each class.
_SUBCATEGORIES: dict[str, set[str]] = {
    INSECT: {"inseqticidebi", "akaricidebi"},
    MITE: {"akaricidebi", "inseqticidebi"},
    FUNGAL: {"phungicidebi"},
    BACTERIAL: {"phungicidebi"},  # only copper-based ones — enforced by _is_copper_product
    VIRAL: set(),                 # nothing in the catalog cures a viral infection
    NUTRIENT: {"mineraluri sasuqi"},
    WEED: {"herbicidebi"},
    # Could-not-classify: stay useful but exclude seeds (sxva) and niche pesticides.
    UNKNOWN: {"inseqticidebi", "akaricidebi", "phungicidebi", "mineraluri sasuqi"},
}

# Keyword signatures (Georgian + Latin/scientific) used to classify a diagnosed condition.
# Checked in order; the first class with a hit wins, so the more specific / harder-to-treat
# classes (viral, bacterial) come before the broad fungal bucket.
_CLASS_PATTERNS: tuple[tuple[str, tuple[str, ...]], ...] = (
    (VIRAL, ("ვირუს", "მოზაიკ", "virus", "mosaic", "tospovirus", "tylcv")),
    (BACTERIAL, (
        "ბაქტერ", "bacter", "ralstonia", "erwinia", "xanthomonas", "pseudomonas",
        "clavibacter", "blight bacter",
    )),
    (MITE, ("ტკიპ", "mite", "tetranychus", "acari")),
    (INSECT, (
        "ბუგრ", "მავნებ", "მწერ", "აფიდ", "ტრიფს", "ფაროსან", "ჭია",
        "aphid", "insect", "larva", "beetle", "moth", "thrip", "whitefly",
        "weevil", "caterpillar", "borer",
    )),
    (FUNGAL, (
        "სოკო", "ჭრაქ", "ნაცარ", "ფიტოფტ", "სიდამპლ", "ხარა", "ლაქიან", "ჟანგ",
        "fung", "mildew", "rust", "blight", "phytophth", "botrytis", "alternaria",
        "septoria", "fusarium", "anthracnose", "rot", "scab",
    )),
    (NUTRIENT, (
        "დეფიციტ", "ნაკლებ", "ქლოროზ", "ნივთიერებ", "deficien", "nutrient",
        "chlorosis", "nutrit",
    )),
    (WEED, ("სარეველ", "weed", "herbicid")),
)

# Markers that identify a copper-based product (the only class with any effect on bacterial
# disease in this catalog).
_COPPER_MARKERS = ("სპილენძ", "copper", "kupr", "კუპრ", "ბორდო", "bordeaux", "cuprum")

# Field weights for relevance scoring. A keyword hit in the active ingredient / target pests is
# a real signal; a hit buried in the marketing description is weak.
_FIELD_WEIGHTS: tuple[tuple[str, int], ...] = (
    ("active_ingredient", 4),
    ("target_text", 3),
    ("name", 3),
    ("summary", 1),
    ("description", 1),
    ("usage_text", 1),
)
_SCORE_NORM = 8  # divides the raw weighted score into a 0..1 relevance for the UI.


def classify_problem(text: str | None) -> str:
    """Classifies a single free-text condition (name + description) into a treatment class."""
    blob = (text or "").lower()
    if not blob.strip():
        return UNKNOWN
    for cls, patterns in _CLASS_PATTERNS:
        if any(pattern in blob for pattern in patterns):
            return cls
    return UNKNOWN


def classify_report(report: dict[str, Any]) -> set[str]:
    """
    Determines the treatment class(es) a diagnosis report covers.

    Always counts the top (most probable) condition; additional conditions only count when
    they are reasonably likely (>= 30%). This keeps a dominant bacterial diagnosis from being
    loosened by a long tail of low-probability "maybe also..." conditions.
    """
    conditions = report.get("top_conditions") or []
    classes: set[str] = set()
    for index, condition in enumerate(conditions):
        if not isinstance(condition, dict):
            continue
        probability = condition.get("probability_match")
        strong = isinstance(probability, (int, float)) and probability >= 0.30
        if index != 0 and not strong:
            continue
        text = " ".join(
            part for part in (condition.get("condition_name"), condition.get("description")) if part
        )
        classes.add(classify_problem(text))
    return classes or {UNKNOWN}


def allowed_subcategories(classes: Iterable[str]) -> set[str]:
    allowed: set[str] = set()
    for cls in classes:
        allowed |= _SUBCATEGORIES.get(cls, set())
    return allowed


def _is_copper_product(product: Any) -> bool:
    blob = " ".join(
        str(value).lower()
        for value in (
            getattr(product, "name", None),
            getattr(product, "active_ingredient", None),
            getattr(product, "summary", None),
            getattr(product, "target_text", None),
        )
        if value
    )
    return any(marker in blob for marker in _COPPER_MARKERS)


def _score_product(product: Any, keywords: Iterable[str]) -> int:
    fields = [
        ((getattr(product, attr, None) or "").lower(), weight)
        for attr, weight in _FIELD_WEIGHTS
    ]
    total = 0
    for keyword in keywords:
        token = keyword.lower().strip()
        if len(token) < 3:
            continue
        best = 0
        for text, weight in fields:
            if weight > best and token in text:
                best = weight
        total += best
    return total


def gate_products(
    products: list[Any],
    keywords: list[str],
    classes: Iterable[str],
    plant_name: str | None = None,
    limit: int = 5,
) -> list[tuple[Any, float]]:
    """
    Keeps only products that can treat the diagnosed class(es), ranked by relevance.

    - Drops products whose subcategory isn't appropriate for the class (an insecticide for a
      bacterial disease, a fertilizer for a fungal one, anything for a viral one).
    - For a purely bacterial diagnosis, keeps only copper-based fungicides.
    - Ignores the plant name when scoring, so a product doesn't qualify just because it shares
      the crop name with the diagnosis (the original false-positive source).
    - Returns [] when nothing qualifies — the caller shows nothing, silently.
    """
    classes = set(classes)
    allowed = allowed_subcategories(classes)
    if not allowed:
        return []

    require_copper = BACTERIAL in classes and FUNGAL not in classes
    plant_kw = (plant_name or "").strip().lower()
    score_keywords = [
        kw for kw in keywords if kw.strip() and kw.strip().lower() != plant_kw
    ]
    if not score_keywords:
        return []

    ranked: list[tuple[Any, float]] = []
    for product in products:
        subcategory = (getattr(product, "subcategory", None) or "").strip().lower()
        if subcategory not in allowed:
            continue
        if require_copper and subcategory == "phungicidebi" and not _is_copper_product(product):
            continue
        score = _score_product(product, score_keywords)
        if score <= 0:
            continue
        ranked.append((product, min(1.0, score / _SCORE_NORM)))

    ranked.sort(key=lambda item: item[1], reverse=True)
    return ranked[:limit]
