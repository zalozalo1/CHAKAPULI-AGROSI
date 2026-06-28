# Docker

This setup runs the FastAPI backend and PostgreSQL together.

## Start

Create or update `.env` from `.env.example`, then run:

```bash
docker compose up --build
```

The backend is available at:

```text
http://localhost:8000
```

Health check:

```text
http://localhost:8000/health
```

## Services

- `postgres`: PostgreSQL 16 with persistent volume `postgres_data`
- `backend`: FastAPI app with hot reload and PostgreSQL connection through the Docker network

Inside Docker, the backend uses:

```text
postgresql+asyncpg://<POSTGRES_USER>:<POSTGRES_PASSWORD>@postgres:5432/<POSTGRES_DB>
```

Do not use `localhost` for `DATABASE_URL` inside Compose; `localhost` would point at the backend container itself.

## Useful Commands

```bash
docker compose logs -f backend
docker compose exec postgres psql -U agrosi -d agrosi
docker compose exec backend python -m scripts.seed_content
docker compose down
docker compose down -v
```

Run `python -m scripts.seed_content` after migrations when you want to import the scraped article and Agronom product JSON files into your local PostgreSQL database. The command is idempotent, so running it more than once updates existing rows instead of creating duplicates.

`docker compose down -v` removes the PostgreSQL data volume.
