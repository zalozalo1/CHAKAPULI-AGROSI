# Agents Architecture

This directory contains everything related to the AI agents in AGROSI: their system prompts, Pydantic output schemas, and the executor loop that powers their decision-making.

---

## How It All Works — The Action Loop

Instead of making a simple one-shot LLM call and printing the result, AGROSI agents use a structured **action-response loop**. Here's the full data flow from a user message to a final response:

```
User Message
    │
    ▼
chat_service.py  ──────────────────────────────────────────────────────────────────────┐
    │  Loads system prompt (from prompts/)                                              │
    │  Injects user profile context                                                     │
    │  Fetches chat history from DB                                                     │
    ▼                                                                                   │
executor.py (run_agent_loop)                                                            │
    │                                                                                   │
    │  Calls LLM with response_format = AgentAction schema                              │
    │                                                                                   │
    ├─── Agent returns { "action": "query", "region": "კახეთი", "content": null }       │
    │         │                                                                         │
    │         ▼                                                                         │
    │     crud.get_region_data(db, "კახეთი")                                            │
    │         │                                                                         │
    │         ▼                                                                         │
    │     Injects DB result into messages as a system tool result                       │
    │         │                                                                         │
    │         └──► Calls LLM again ────────────────────────────────────────────────── ┐ │
    │                                                                                 │ │
    ├─── Agent returns { "action": "talk", "region": null, "content": "კახეთში..." } ◄─┘│
    │         │                                                                         │
    ▼         ▼                                                                         │
  Final Georgian text is returned to chat_service.py                                    │
    │                                                                                   │
    ▼                                                                                   │
  Saved to DB as assistant message  ◄────────────────────────────────────────────────┘
    │
    ▼
  Returned to caller (FastAPI endpoint / test.py)
```

---

## The AgentAction Schema (`schemas/schemas.py`)

All AGROSI chat agents are forced to output a strict JSON structure on every response:

```json
{
    "action": "query" | "talk",
    "region": "<georgian region name or null>",
    "content": "<final response in Georgian or null>"
}
```

| Field | When `action = "query"` | When `action = "talk"` |
|---|---|---|
| `action` | `"query"` | `"talk"` |
| `region` | Region name the agent wants to look up | `null` |
| `content` | `null` | Full Georgian response text |

> **Why force this schema?**  
> OpenRouter's `response_format` parameter enforces strict JSON output. This means the executor can safely `json.loads()` every single response without try/except spaghetti. The agent can never accidentally return free text.

---

## The Executor (`executor.py`)

`run_agent_loop()` is the core engine. It runs up to `MAX_LOOP_ITERATIONS` (default: 3) times per user message:

1. **Calls the LLM** with the current message history and `response_format=AgentAction`.
2. **If action = `"query"`**: Fetches region data from `database/crud.get_region_data()` and appends the result as a system message, then loops back.
3. **If action = `"talk"`**: Returns `content` immediately as the final answer.

The 3-iteration safety cap prevents runaway loops in edge cases where the model keeps querying.

---

## System Prompts (`prompts/`)

Each agent has its own `.md` file that defines its persona, responsibilities, and the mandatory output format rules.

| File | Agent | Key Behavior |
|---|---|---|
| `main.agent.md` | Main Agricultural Assistant | General farming advice, queries region when mentioned |
| `plantSpecialist.agent.md` | Plant Specialist | Deep plant knowledge, queries region when soil/climate is relevant |
| `regions.agent.md` | Regional Expert | **Always** queries the DB before responding about a region |
| `plantAnalyser.agent.md` | Plant Analyzer (Fallback) | Does NOT use AgentAction — uses `PlantHealthReport` schema directly |

> **Note on plantAnalyser**: This agent is exclusively used for image-based disease diagnosis (via `LLM_fallback.py`). It outputs a `PlantHealthReport` JSON, not an `AgentAction`. It does not go through the executor loop.

---

## Available Georgian Regions (Database)

All 12 regions are seeded automatically when `init_db()` is called. Each region record contains:
- English and Georgian names + search aliases
- Climate description
- Soil types
- Average temperature range
- Annual rainfall
- Primary crops
- Agricultural notes
- Common risks

The agents can query any of these: **Kakheti, Imereti, Adjara, Guria, Samegrelo-Zemo Svaneti, Racha-Lechkhumi and Kvemo Svaneti, Shida Kartli, Kvemo Kartli, Samtskhe-Javakheti, Mtskheta-Mtianeti, Tbilisi, Abkhazia.**

Lookups are fuzzy-matched (case-insensitive, supports Georgian script), so `"kakheti"`, `"Kakheti"`, and `"კახეთი"` all resolve to the same record.
