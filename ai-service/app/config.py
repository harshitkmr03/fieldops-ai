import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    """Centralized environment configuration for the FastAPI AI & RAG service."""
    database_url: str = os.getenv("DATABASE_URL", "").strip()
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
    gemini_embedding_model: str = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001").strip()
    internal_service_secret: str = os.getenv("INTERNAL_SERVICE_SECRET", "dev-internal-secret").strip()


def get_settings() -> Settings:
    # Read dynamically so test suites can override os.environ cleanly
    return Settings(
        database_url=os.getenv("DATABASE_URL", "").strip(),
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip(),
        gemini_embedding_model=os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001").strip(),
        internal_service_secret=os.getenv("INTERNAL_SERVICE_SECRET", "dev-internal-secret").strip(),
    )
