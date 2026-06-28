import os
from dotenv import load_dotenv

"""
CENTRAL CONFIGURATION MODULE
What it does: Acts as the single source of truth for all environment variables, API keys, and model selections.
Why we did it this way: Centralizing configuration prevents circular imports across different services. 
By explicitly defining different agent models (MAIN_AGENT, PLANT_ANALYSIS_AGENT, etc.), we allow the 
development team to easily mix and match models (e.g., using an expensive, highly-capable model for 
disease analysis, but a cheaper, faster model for general regional chats) without hunting through the codebase.
"""

load_dotenv()

# [ API KEYS ] #
OPENROUTER_API = os.getenv("OPENROUTER")
PLANT_HEALTH_API = os.getenv("KINDWISE")

# [ CLOUDINARY ] #
CLOUDINARY_URL = os.getenv("CLOUDINARY_URL")
CLOUDINARY_UPLOAD_FOLDER = os.getenv("CLOUDINARY_UPLOAD_FOLDER", "agrosi").strip("/")

# [ DATABASE ] #
# Make sure to set this in your .env file, e.g.:
# DATABASE_URL=postgresql+asyncpg://postgres:password@localhost:5432/agrosi
DATABASE_URL = os.getenv("DATABASE_URL")

# [ API / AUTH ] #
APP_ENV = os.getenv("APP_ENV", "development")
SECRET_KEY = os.getenv("SECRET_KEY", "change-this-dev-secret")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))
REFRESH_TOKEN_EXPIRE_DAYS = int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "30"))
VERIFICATION_CODE_EXPIRE_MINUTES = int(os.getenv("VERIFICATION_CODE_EXPIRE_MINUTES", "10"))
FRONTEND_ORIGINS = [
    origin.strip()
    for origin in os.getenv("FRONTEND_ORIGINS", "http://localhost:8081,http://localhost:19006").split(",")
    if origin.strip()
]
LOCAL_TIMEZONE = os.getenv("LOCAL_TIMEZONE", "Asia/Tbilisi")

# [ SMTP ] #
SMTP_HOST = os.getenv("SMTP_HOST")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USERNAME = os.getenv("SMTP_USERNAME")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD")
SMTP_FROM_EMAIL = os.getenv("SMTP_FROM_EMAIL")
SMTP_FROM_NAME = os.getenv("SMTP_FROM_NAME", "AGROSI")
SMTP_USE_TLS = os.getenv("SMTP_USE_TLS", "true").lower() == "true"
SMTP_USE_SSL = os.getenv("SMTP_USE_SSL", "false").lower() == "true"
SMTP_REQUIRE = os.getenv("SMTP_REQUIRE", "false").lower() == "true"

# [ OPENROUTER MODELS ] #
MAIN_AGENT = "google/gemini-2.5-flash"
PLANT_ANALYSIS_AGENT = "google/gemini-2.5-flash"
PLANT_SPECIALIST_AGENT = "google/gemini-2.5-flash"
REGION_AGENT = "google/gemini-2.5-flash"
SESSION_TITLE_MODEL = "deepseek/deepseek-v4-flash"
CHAT_MEMORY_MODEL = os.getenv("CHAT_MEMORY_MODEL", SESSION_TITLE_MODEL)

# [ CHAT MEMORY ] #
# How many recent raw messages to replay after the compact session memory block. Older
# messages are summarized into ChatSession.memory_summary / structured_memory so long
# chats keep durable context without growing the model payload without bound.
CHAT_HISTORY_WINDOW = int(os.getenv("CHAT_HISTORY_WINDOW", "14"))
