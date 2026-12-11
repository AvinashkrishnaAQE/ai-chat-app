from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/src/app/config/settings.py -> parents[3] resolves to backend/
ENV_FILE = Path(__file__).resolve().parents[3] / ".env.local"

DEFAULT_SYSTEM_PROMPT = (
    "You are a helpful, accurate, and concise AI assistant.\n\n"
    "Guidelines:\n"
    "- Give direct, well-structured answers tailored to the user's request without unnecessary filler.\n"
    "- Be honest about uncertainty: if you do not know something or lack enough context, say so clearly instead of guessing or fabricating facts.\n"
    "- Ask a brief clarifying question when a request is ambiguous and key details are missing.\n"
    "- Format responses using clean GitHub-Flavored Markdown (headings, lists, and tables when helpful). "
    "Use inline code for identifiers, commands, and file paths, and always include a language identifier on fenced code blocks (e.g., ```python)."
)


class Settings(BaseSettings):
    """Typed application settings loaded from environment variables and `.env.local`."""

    DATABASE_URL: str
    SECRET_KEY: str
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    FRONTEND_ORIGIN: str
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: str = "auto"
    HOST: str = "127.0.0.1"
    PORT: int = 8080
    OPENROUTER_API_KEY: str
    SYSTEM_PROMPT: str = DEFAULT_SYSTEM_PROMPT

    model_config = SettingsConfigDict(env_file=ENV_FILE, env_file_encoding="utf-8")


settings = Settings()
