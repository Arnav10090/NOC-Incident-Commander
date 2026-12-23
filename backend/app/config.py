# ABOUTME: Application settings loaded from environment variables.
# ABOUTME: Uses pydantic-settings for validation and .env file support.

import os
from pathlib import Path

from dotenv import dotenv_values
from pydantic_settings import BaseSettings

_ENV_FILE = Path(__file__).resolve().parent.parent / ".env"
_dotenv = dotenv_values(str(_ENV_FILE)) if _ENV_FILE.exists() else {}


def _resolve(key: str, default: str = "") -> str:
    """Use env var if non-empty, otherwise fall back to .env file, then default."""
    val = os.environ.get(key, "")
    return val if val else _dotenv.get(key, default)


class Settings(BaseSettings):
    database_url: str
    portkey_api_key: str
    portkey_base_url: str
    portkey_model: str
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_phone_number: str = ""
    elevenlabs_api_key: str = ""
    elevenlabs_voice_id: str = ""
    sendgrid_api_key: str = ""
    sendgrid_from_email: str = ""
    escalation_enabled: bool = False
    escalation_base_url: str = ""


settings = Settings(
    database_url=_resolve("DATABASE_URL", "postgresql+asyncpg://noc:noc_dev@localhost:5432/noc"),
    portkey_api_key=_resolve("PORTKEY_API_KEY"),
    portkey_base_url=_resolve("PORTKEY_BASE_URL", "https://portkeygateway.perficient.com/v1"),
    portkey_model=_resolve("PORTKEY_MODEL", "@dsvertex/anthropic.claude-haiku-4-5@20251001"),
    twilio_account_sid=_resolve("TWILIO_ACCOUNT_SID"),
    twilio_auth_token=_resolve("TWILIO_AUTH_TOKEN"),
    twilio_phone_number=_resolve("TWILIO_PHONE_NUMBER"),
    elevenlabs_api_key=_resolve("ELEVENLABS_API_KEY"),
    elevenlabs_voice_id=_resolve("ELEVENLABS_VOICE_ID"),
    sendgrid_api_key=_resolve("SENDGRID_API_KEY"),
    sendgrid_from_email=_resolve("SENDGRID_FROM_EMAIL"),
    escalation_enabled=_resolve("ESCALATION_ENABLED", "false").lower() == "true",
    escalation_base_url=_resolve("ESCALATION_BASE_URL"),
)
