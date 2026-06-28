"""
LANGUAGE DETECTION
What it does: Decides whether a user message is Georgian or English so the chatbot can answer
in the same language the user wrote in.

Why script-based (not an LLM call): Georgian (Mkhedruli/Mtavruli/Asomtavruli) and English
(Latin) live in completely separate Unicode blocks, so counting which script dominates the
letters is deterministic, instant, and free — no extra model round-trip. Anything ambiguous
(empty text, only digits/emoji/punctuation) falls back to the default, which is Georgian.
"""

import re

SUPPORTED_LANGUAGES = ("ka", "en")
DEFAULT_LANGUAGE = "ka"

# Mkhedruli + Asomtavruli (10A0–10FF), Mtavruli (1C90–1CBF), Nuskhuri supplement (2D00–2D2F).
_GEORGIAN_RE = re.compile("[Ⴀ-ჿᲐ-Ჿⴀ-⴯]")
_LATIN_RE = re.compile(r"[A-Za-z]")

LANGUAGE_NAMES = {
    "ka": "Georgian (ქართული)",
    "en": "English",
}


def detect_language(text: str | None, default: str = DEFAULT_LANGUAGE) -> str:
    """
    Returns 'ka' or 'en' based on which script the message's letters are mostly written in.

    Ties and letterless input resolve to `default` (Georgian), so a question that is mostly
    Georgian with an English product name stays Georgian, and vice-versa.
    """
    if not text:
        return default

    georgian = len(_GEORGIAN_RE.findall(text))
    latin = len(_LATIN_RE.findall(text))

    if georgian == 0 and latin == 0:
        return default
    if latin > georgian:
        return "en"
    return "ka"


def language_name(language: str) -> str:
    return LANGUAGE_NAMES.get(language, LANGUAGE_NAMES[DEFAULT_LANGUAGE])
