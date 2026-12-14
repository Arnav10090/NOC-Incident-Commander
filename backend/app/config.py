# ABOUTME: Application settings loaded from environment variables.
# ABOUTME: Uses pydantic-settings for validation and .env file support.

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env")

    database_url: str = "postgresql+asyncpg://noc:noc_dev@localhost:5432/noc"
    portkey_api_key: str = ""


settings = Settings()
