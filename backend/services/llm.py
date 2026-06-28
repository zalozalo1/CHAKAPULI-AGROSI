"""
OPENROUTER HTTP CLIENT
What it does: Thin async wrapper around OpenRouter's OpenAI-compatible Chat Completions
API, built directly on httpx.

Why we did it this way: The whole AI layer (chat agents + plant diagnosis) goes through
this one module. Talking to the documented HTTP API directly — instead of a third-party
SDK — means we control the exact request/response shape, get first-class async support for
FastAPI, and unlock token streaming (Server-Sent Events) for the chat UI. Two entrypoints:

  - chat_completion()        : one-shot call, returns the assistant message string.
  - chat_completion_stream() : async generator that yields content tokens as they arrive.
"""

import json
from typing import Any, AsyncIterator, Optional

import httpx

from config.config import OPENROUTER_API

OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"

# OpenRouter likes (but does not require) these attribution headers.
_EXTRA_HEADERS = {
    "HTTP-Referer": "https://agrosi.app",
    "X-Title": "AGROSI",
}


class LLMError(RuntimeError):
    """Raised when OpenRouter returns an error or is unreachable."""


def _headers() -> dict[str, str]:
    if not OPENROUTER_API:
        raise LLMError(
            "OPENROUTER api key is not configured. Set OPENROUTER in your .env file."
        )
    return {
        "Authorization": f"Bearer {OPENROUTER_API}",
        "Content-Type": "application/json",
        **_EXTRA_HEADERS,
    }


def _build_payload(
    messages: list[dict[str, Any]],
    model: str,
    response_format: Optional[dict[str, Any]],
    temperature: Optional[float],
    stream: bool,
) -> dict[str, Any]:
    payload: dict[str, Any] = {"model": model, "messages": messages}
    if response_format is not None:
        payload["response_format"] = response_format
    if temperature is not None:
        payload["temperature"] = temperature
    if stream:
        payload["stream"] = True
    return payload


async def chat_completion(
    messages: list[dict[str, Any]],
    model: str,
    response_format: Optional[dict[str, Any]] = None,
    temperature: Optional[float] = None,
    timeout: float = 90.0,
) -> str:
    """One-shot chat completion. Returns the assistant message content string."""
    payload = _build_payload(messages, model, response_format, temperature, stream=False)
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(
                f"{OPENROUTER_BASE_URL}/chat/completions",
                headers=_headers(),
                json=payload,
            )
            response.raise_for_status()
            data = response.json()
    except httpx.HTTPStatusError as exc:
        raise LLMError(f"OpenRouter returned {exc.response.status_code}: {exc.response.text}") from exc
    except httpx.HTTPError as exc:
        raise LLMError(f"Could not reach OpenRouter: {exc}") from exc

    try:
        return data["choices"][0]["message"]["content"] or ""
    except (KeyError, IndexError, TypeError) as exc:
        raise LLMError(f"Unexpected OpenRouter response shape: {data}") from exc


async def chat_completion_stream(
    messages: list[dict[str, Any]],
    model: str,
    temperature: Optional[float] = None,
    timeout: float = 120.0,
) -> AsyncIterator[str]:
    """
    Streams an assistant reply token-by-token.

    Yields content deltas (strings). Keep-alive comment lines and the terminal
    [DONE] marker are filtered out, so callers only see real text.
    """
    payload = _build_payload(messages, model, None, temperature, stream=True)
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            async with client.stream(
                "POST",
                f"{OPENROUTER_BASE_URL}/chat/completions",
                headers=_headers(),
                json=payload,
            ) as response:
                response.raise_for_status()
                async for line in response.aiter_lines():
                    if not line or not line.startswith("data:"):
                        # Skip blank lines and SSE keep-alive comments (": ...").
                        continue
                    data = line[len("data:"):].strip()
                    if data == "[DONE]":
                        break
                    try:
                        chunk = json.loads(data)
                    except json.JSONDecodeError:
                        continue
                    choices = chunk.get("choices") or []
                    if not choices:
                        continue
                    token = (choices[0].get("delta") or {}).get("content")
                    if token:
                        yield token
    except httpx.HTTPStatusError as exc:
        raise LLMError(f"OpenRouter returned {exc.response.status_code} during stream.") from exc
    except httpx.HTTPError as exc:
        raise LLMError(f"Could not reach OpenRouter during stream: {exc}") from exc
