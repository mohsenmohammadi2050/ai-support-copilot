from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).with_name(".env"),
        env_file_encoding="utf-8",
        env_prefix="COPILOT_",
        extra="ignore",
    )
    
    database_url_dev: SecretStr
    database_url_test: SecretStr | None = None