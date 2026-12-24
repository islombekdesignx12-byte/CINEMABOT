"""Mandatory-channel check — a faithful port of bot/services/subscription.py (same rules)."""
from __future__ import annotations

import asyncio
import time
from urllib.parse import urlparse

from . import db
from .telegram import TelegramClient, TelegramError

NOT_MEMBER = {"left", "kicked"}
_cache: dict[int, tuple[float, list[str]]] = {}
CACHE_TTL = 30.0


def normalize_channel_reference(raw: str) -> str:
    value = (raw or "").strip()
    if not value:
        return ""
    if value.startswith(("https://", "http://")):
        parsed = urlparse(value)
        host = parsed.netloc.lower().removeprefix("www.")
        if host not in {"t.me", "telegram.me"}:
            return ""
        path = parsed.path.strip("/")
        if not path or path.startswith(("+", "joinchat/")):
            return ""
        path = path.split("/")[0].split("?")[0].lstrip("@")
        return f"@{path}" if path else ""
    if value.startswith(("t.me/", "telegram.me/")):
        return normalize_channel_reference("https://" + value)
    if value.startswith("@"):
        username = value[1:].strip()
        return f"@{username}" if username else ""
    if value.startswith("-100") or value.isdigit():
        return value
    return f"@{value}"


def subscribe_url(chat_id: str) -> str | None:
    v = (chat_id or "").strip()
    if v.startswith("@"):
        return f"https://t.me/{v.lstrip('@')}"
    if v.startswith(("http://", "https://")):
        return v
    return None  # numeric ids have no public link


async def mandatory_channels() -> list[dict]:
    def q(conn):
        return db.rows(conn.execute("SELECT chat_id, title FROM channels WHERE is_mandatory=1 ORDER BY id"))

    seen: set[str] = set()
    out = []
    for row in await db.read(q):
        ch = normalize_channel_reference(row["chat_id"])
        if ch and ch not in seen:
            seen.add(ch)
            out.append({"chat_id": ch, "title": row["title"], "url": subscribe_url(ch)})
    return out


async def unsubscribed(tg: TelegramClient, user_id: int, fresh: bool = False) -> list[dict]:
    """Channels the user still has to join. Fail-closed on Telegram errors, exactly like the bot."""
    channels = await mandatory_channels()
    if not channels:
        return []
    now = time.monotonic()
    hit = _cache.get(user_id)
    if hit and not fresh and now - hit[0] < CACHE_TTL:
        missing_ids = set(hit[1])
        return [c for c in channels if c["chat_id"] in missing_ids]

    async def check(c: dict) -> bool:
        try:
            m = await asyncio.to_thread(tg.get_chat_member, c["chat_id"], user_id)
            return m.get("status") in NOT_MEMBER
        except TelegramError:
            return True

    flags = await asyncio.gather(*(check(c) for c in channels))
    missing = [c for c, bad in zip(channels, flags) if bad]
    _cache[user_id] = (now, [c["chat_id"] for c in missing])
    if len(_cache) > 20000:
        _cache.clear()
    return missing
