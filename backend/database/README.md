# Database Architecture

This directory contains the asynchronous PostgreSQL connection manager for the AGROSI backend.

## Core Architecture

The database layer follows the **Repository Pattern**. This means that our FastAPI routes and AI services (like `chat_service.py`) never write raw SQL or interact with tables directly. Instead, they call helper functions inside `crud.py`. This ensures our application logic remains decoupled from our database vendor.

### 1. Connection & Engine (`database.py`)
We use **SQLAlchemy 2.0** with the async PostgreSQL driver.
- **PostgreSQL (`asyncpg`)**: The backend requires `DATABASE_URL` in `.env`, for example `postgresql+asyncpg://user:pass@localhost:5432/agrosi`.
- There is no SQLite fallback anymore. Startup fails fast when `DATABASE_URL` is missing or does not use `postgresql+asyncpg://`.

### 2. Schema Models (`../models/`)
Models now live in the top-level `models/` package.
- **Core account tables**: `User`, `UserProfile`, `UserSettings`, `AuthVerificationCode`, and `UserSession`.
- **Existing AI tables**: `ChatSession`, `ChatMessage`, and `GeorgianRegion`.
`database/models.py` remains only as a compatibility re-export for older imports.
> *Note: We use string UUIDs for primary keys instead of integers. This prevents attackers from guessing session IDs and makes distributed cloud deployments much easier later on.*

### 3. Queries (`../crud/`)
CRUD functions now live in the top-level `crud/` package, grouped by domain:
- `crud/users.py`
- `crud/auth.py`
- `crud/chat.py`
- `crud/regions.py`
`database/crud.py` remains only as a compatibility re-export for older imports.

## Data Flow (How Saving/Loading Works)

When a user sends a chat message, the following sequence occurs automatically in `chat_service.py`:

1. **Save User Message**: `add_message_to_session()` stores the user's message and any media metadata in the `messages` table.
2. **Compact Old Memory**: `build_llm_context_messages()` updates `ChatSession.memory_summary` and `structured_memory` for messages that have fallen outside the raw window.
3. **Load Recent Context**: The model receives the compact session memory plus the latest `CHAT_HISTORY_WINDOW` raw messages (default 14), formatted with diagnosis reports, product cards, image URLs, timestamps, and tool-call audit metadata.
4. **Inject Context**: The service prepends the system prompt and the user's profile/land context to the array.
5. **Generate**: The payload is sent to OpenRouter.
6. **Save AI Message**: The assistant response, product cards, and tool-call audit records are saved back to the database.

By letting the database handle state, the frontend never has to transmit heavy chat histories over the network. It only ever sends the `session_id` and the latest message string!
