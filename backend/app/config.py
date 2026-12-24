"""Settings. Reads ../bot/.env (shared with the bot) then backend/.env; real env vars win."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "backend"


def _bool(v: str | None, default: bool) -> bool:
    if v is None or v == "":
        return default
    return v.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    bot_token: str
    admin_ids: tuple[int, ...]
    db_path: Path
    bot_dir: Path
    locales_dir: Path
    data_dir: Path
    secret_key: bytes
    env: str = "production"
    allowed_origins: tuple[str, ...] = ()
    public_url: str = ""
    initdata_max_age: int = 86400
    stream_token_ttl: int = 7200
    enforce_subscription: bool = True
    rate_limit_per_min: int = 240
    rate_limit_user_per_min: int = 180
    tz: str = "Asia/Tashkent"
    tg_api_base: str = "https://api.telegram.org"
    backup_keep: int = 14
    backup_dir: Path = field(default=Path("backups"))
    upload_dir: Path = field(default=Path("uploads"))
    posters_dir: Path = field(default=Path("posters"))

    @property
    def zone(self) -> ZoneInfo:
        return ZoneInfo(self.tz)

    @property
    def is_dev(self) -> bool:
        return self.env == "dev"


def load_settings() -> Settings:
    bot_dir = Path(os.getenv("BOT_DIR", str(ROOT / "bot"))).resolve()
    # Priority: process env > backend/.env > bot/.env  (load_dotenv never overrides existing vars)
    load_dotenv(BACKEND_DIR / ".env")
    load_dotenv(bot_dir / ".env")

    token = os.getenv("BOT_TOKEN", "").strip()
    if not token or token == "YOUR_BOT_TOKEN":
        raise RuntimeError("BOT_TOKEN topilmadi (bot/.env yoki backend/.env).")
    admin_ids = tuple(int(x) for x in os.getenv("ADMIN_IDS", "").replace(" ", "").split(",") if x)

    raw_db = Path(os.getenv("DB_PATH", "data/database.db"))
    db_path = raw_db if raw_db.is_absolute() else (bot_dir / raw_db)
    db_path = db_path.resolve()

    secret = os.getenv("SECRET_KEY", "").strip()
    if not secret or secret == "change-me":
        # Derived fallback so a missing SECRET_KEY never means "no signing"; still secret, still stable.
        import hashlib

        secret = hashlib.sha256(b"islombek-studios-stream:" + token.encode()).hexdigest()

    data_dir = db_path.parent
    return Settings(
        bot_token=token,
        admin_ids=admin_ids,
        db_path=db_path,
        bot_dir=bot_dir,
        locales_dir=bot_dir / "locales",
        data_dir=data_dir,
        secret_key=secret.encode(),
        env=os.getenv("APP_ENV", "production").strip().lower(),
        allowed_origins=tuple(o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()),
        public_url=os.getenv("PUBLIC_URL", "").strip().rstrip("/"),
        initdata_max_age=int(os.getenv("INITDATA_MAX_AGE", "86400")),
        stream_token_ttl=int(os.getenv("STREAM_TOKEN_TTL", "7200")),
        enforce_subscription=_bool(os.getenv("ENFORCE_SUBSCRIPTION"), True),
        rate_limit_per_min=int(os.getenv("RATE_LIMIT_PER_MIN", "240")),
        rate_limit_user_per_min=int(os.getenv("RATE_LIMIT_USER_PER_MIN", "180")),
        tz=os.getenv("APP_TZ", "Asia/Tashkent"),
        tg_api_base=os.getenv("TELEGRAM_API_BASE", "https://api.telegram.org").rstrip("/"),
        backup_keep=int(os.getenv("BACKUP_KEEP", "14")),
        backup_dir=data_dir / "backups",
        upload_dir=data_dir / "uploads",
        posters_dir=data_dir / "posters",
    )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return load_settings()
