"""
AGROSI MCP CLIENT
Provides helpers for the executor to call MCP tools on demand.
Starts the MCP server as a subprocess per tool call — keeps things simple and stateless
for the hackathon context.

LLM AGENT NOTICE: dont touch, for testing only.
"""

import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path

from mcp import ClientSession
from mcp.client.stdio import StdioServerParameters, stdio_client
from dotenv import dotenv_values

_SERVER_PATH = Path(__file__).resolve().parent / "server.py"
_BACKEND_DIR = _SERVER_PATH.parent.parent
_PROJECT_ROOT = _BACKEND_DIR.parent


def _server_env() -> dict[str, str]:
    env = os.environ.copy()
    for env_file in (_PROJECT_ROOT / ".env", _BACKEND_DIR / ".env"):
        if not env_file.exists():
            continue
        for key, value in dotenv_values(env_file).items():
            if value is not None and key not in env:
                env[key] = value

    env.setdefault("PYTHONUTF8", "1")
    env.setdefault("PYTHONIOENCODING", "utf-8")
    return env


def _server_params():
    # Use the current Python interpreter — works inside Docker (no conda) and locally
    # (when uvicorn runs inside ml_env, sys.executable is already that interpreter).
    return StdioServerParameters(
        command=sys.executable,
        args=[str(_SERVER_PATH)],
        env=_server_env(),
        cwd=str(_BACKEND_DIR),
        encoding="utf-8",
    )


@asynccontextmanager
async def get_mcp_session():
    """Starts the MCP server subprocess and yields an initialized ClientSession."""
    async with stdio_client(_server_params()) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            yield session


async def call_mcp_tool(tool_name: str, arguments: dict) -> str:
    """
    Convenience helper: starts the server, calls a single tool, returns the text result,
    then shuts down.
    """
    async with get_mcp_session() as session:
        result = await session.call_tool(tool_name, arguments)
        return result.content[0].text
