from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.orm import declarative_base
from config.config import DATABASE_URL

"""
DATABASE CONNECTION MANAGER
What it does: Establishes the asynchronous PostgreSQL connection using SQLAlchemy.
Why: FastAPI should use async database I/O so request handling is not blocked by
database calls. The backend now expects PostgreSQL explicitly through DATABASE_URL.
"""

if not DATABASE_URL:
    raise RuntimeError(
        "DATABASE_URL is required. Example: "
        "postgresql+asyncpg://postgres:password@localhost:5432/agrosi"
    )

if not DATABASE_URL.startswith("postgresql+asyncpg://"):
    raise RuntimeError("DATABASE_URL must use the async PostgreSQL driver: postgresql+asyncpg://")

# Create the async engine
engine = create_async_engine(DATABASE_URL, echo=False, pool_pre_ping=True)

# Create the async session factory
AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False
)

# Declarative base for models
Base = declarative_base()

async def get_db():
    """FastAPI dependency to get a database session."""
    async with AsyncSessionLocal() as session:
        yield session

async def init_db():
    """Seeds static data after Alembic migrations have prepared the schema."""
    from crud.plants import seed_plants
    from crud.regions import seed_regions

    async with AsyncSessionLocal() as db:
        await seed_regions(db)
        await seed_plants(db)
