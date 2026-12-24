"""Auth dependencies. EVERY protected route re-verifies the signed initData server-side."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from fastapi import Depends, HTTPException, Request

from . import channels, repo
from .config import Settings, get_settings
from .security import AuthError, limiter, verify_init_data
from .telegram import TelegramClient


class ApiError(HTTPException):
    def __init__(self, status: int, code: str, message: str, **extra: Any):
        super().__init__(status_code=status, detail={"code": code, "message": message, **extra})


_tg: TelegramClient | None = None


def get_tg() -> TelegramClient:
    global _tg
    if _tg is None:
        s = get_settings()
        _tg = TelegramClient(s.bot_token, s.tg_api_base)
    return _tg


@dataclass
class Auth:
    user_id: int
    tg_user: dict
    db_user: dict
    role: str | None  # 'super' | 'limited' | None

    @property
    def lang(self) -> str:
        return self.db_user.get("language") or "uz"


async def current_user(request: Request) -> Auth:
    s = get_settings()
    header = request.headers.get("authorization", "")
    if not header.lower().startswith("tma "):
        raise ApiError(401, "unauthorized", "Telegram orqali oching (Authorization: tma <initData>)")
    try:
        info = verify_init_data(header[4:].strip(), s.bot_token, s.initdata_max_age)
    except AuthError as e:
        raise ApiError(401, e.code, e.message)

    u = info["user"]
    if not limiter.allow(f"user:{u['id']}", s.rate_limit_user_per_min):
        raise ApiError(429, "rate_limited", "Juda ko'p so'rov, birozdan keyin urinib ko'ring")

    full_name = " ".join(x for x in (u.get("first_name"), u.get("last_name")) if x) or str(u["id"])
    row = await repo.login_user(u["id"], u.get("username"), full_name, u.get("language_code"))
    if row["is_blocked"]:
        raise ApiError(403, "blocked", "Siz botdan bloklangansiz")
    await repo.touch_activity(u["id"], u.get("username"), full_name)
    return Auth(u["id"], u, row, await repo.role_of(u["id"]))


async def member(auth: Auth = Depends(current_user)) -> Auth:
    """Authenticated + passed the bot's mandatory-channel check (if enforced)."""
    s: Settings = get_settings()
    if s.enforce_subscription and auth.role is None:
        missing = await channels.unsubscribed(get_tg(), auth.user_id)
        if missing:
            raise ApiError(403, "subscription_required", "Avval kanallarga obuna bo'ling", channels=missing)
    return auth


async def admin(auth: Auth = Depends(current_user)) -> Auth:
    if auth.role is None:
        raise ApiError(403, "forbidden", "Admin huquqi yo'q")
    return auth


async def super_admin(auth: Auth = Depends(admin)) -> Auth:
    if auth.role != "super":
        raise ApiError(403, "forbidden", "Faqat super admin uchun")
    return auth
