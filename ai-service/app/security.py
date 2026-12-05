import hmac
from fastapi import Header, HTTPException, status
from app.config import get_settings


def verify_internal_secret(x_internal_secret: str | None = Header(default=None)) -> None:
    """
    Protects FastAPI endpoints when deployed on Render's public free-tier URLs.
    Only our Java Spring Boot backend knows `INTERNAL_SERVICE_SECRET`, preventing
    unauthorized callers from consuming Gemini API quota.
    """
    expected = get_settings().internal_service_secret
    if not expected:
        return
    if not x_internal_secret or not hmac.compare_digest(x_internal_secret, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Internal-Secret header",
        )
