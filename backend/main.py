from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.routes.auth import router as auth_router
from api.routes.chat import router as chat_router
from api.routes.content import router as content_router
from api.routes.discussions import router as discussions_router
from api.routes.harvests import router as harvests_router
from api.routes.lands import router as lands_router
from api.routes.plants import router as plants_router
from api.routes.users import router as users_router
from config.config import FRONTEND_ORIGINS
from database.database import init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    yield


app = FastAPI(title="AGROSI API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(users_router)
app.include_router(plants_router)
app.include_router(lands_router)
app.include_router(harvests_router)
app.include_router(chat_router)
app.include_router(content_router)
app.include_router(discussions_router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
