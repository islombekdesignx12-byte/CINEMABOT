"""Admin broadcast: draft -> (optional test) -> explicit confirm -> background send with live stats.

Safety:
* `confirm` is an atomic status flip (draft -> running); a second confirm can never start a second run.
* Only one broadcast may run at a time.
* A restart marks interrupted runs as 'interrupted' (never silently resumed -> never double-sent).
* Recipients = users.is_blocked = 0, the same audience as the bot's own broadcast.
* Blocked-bot users (403) are flagged is_blocked=1, exactly like bot/services/broadcast_service.py.
"""
from __future__ import annotations

import asyncio
import json
import logging
import time
from pathlib import Path

from . import db
from .telegram import TelegramClient, TelegramError

log = logging.getLogger("broadcast")
SEND_DELAY = 0.05  # ~20 msg/s, same pacing as the bot
_tasks: dict[int, asyncio.Task] = {}
_cancel: set[int] = set()


class BroadcastError(Exception):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


def _keyboard(buttons: list[dict] | None) -> dict | None:
    if not buttons:
        return None
    return {"inline_keyboard": [[{"text": b["text"], "url": b["url"]}] for b in buttons]}


def validate_buttons(raw: list | None) -> list[dict]:
    out = []
    for b in (raw or [])[:3]:
        text = str(b.get("text", "")).strip()
        url = str(b.get("url", "")).strip()
        if not text or len(text) > 64:
            raise BroadcastError("invalid_button", "Tugma matni 1-64 belgi bo'lishi kerak")
        if not url.lower().startswith(("https://", "http://", "tg://")) or len(url) > 512:
            raise BroadcastError("invalid_button", "Tugma havolasi http(s):// bilan boshlanishi kerak")
        out.append({"text": text, "url": url})
    return out


async def create_draft(admin_id: int, text: str, parse_html: bool, buttons: list[dict], photo_path: Path | None) -> dict:
    text = text.strip()
    limit = 1024 if photo_path else 4096
    if not text or len(text) > limit:
        raise BroadcastError("invalid_text", f"Matn 1-{limit} belgi bo'lishi kerak")

    def tx(c):
        audience = c.execute("SELECT COUNT(*) FROM users WHERE is_blocked=0").fetchone()[0]
        cur = c.execute(
            "INSERT INTO miniapp_broadcasts (admin_id, text, parse_html, buttons, photo_path, status, total, created_at) "
            "VALUES (?,?,?,?,?,'draft',?,?)",
            (admin_id, text, int(parse_html), json.dumps(buttons), str(photo_path) if photo_path else None, audience, int(time.time())))
        return cur.lastrowid

    bid = await db.write(tx)
    return await get(bid)


async def get(bid: int) -> dict | None:
    row = await db.read(lambda c: db.one(c.execute("SELECT * FROM miniapp_broadcasts WHERE id=?", (bid,))))
    return _public(row) if row else None


async def list_recent(limit: int = 20) -> list[dict]:
    rows = await db.read(lambda c: db.rows(c.execute("SELECT * FROM miniapp_broadcasts ORDER BY id DESC LIMIT ?", (limit,))))
    return [_public(r) for r in rows]


def _public(r: dict) -> dict:
    done = r["sent"] + r["failed"] + r["blocked"]
    return {"id": r["id"], "status": r["status"], "text": r["text"], "parse_html": bool(r["parse_html"]),
            "buttons": json.loads(r["buttons"] or "[]"), "has_photo": bool(r["photo_path"]), "total": r["total"],
            "sent": r["sent"], "failed": r["failed"], "blocked": r["blocked"], "processed": done,
            "progress": round(done / r["total"], 4) if r["total"] else (1.0 if r["status"] == "done" else 0.0),
            "created_at": r["created_at"], "started_at": r["started_at"], "finished_at": r["finished_at"]}


def _send(tg: TelegramClient, chat_id: int, b: dict, photo, kb) -> tuple[dict, str | None]:
    html = bool(b["parse_html"])
    if photo is not None:
        res = tg.send_photo(chat_id, photo, b["text"], html, kb)
        return res, (res["photo"][-1]["file_id"] if isinstance(photo, Path) else None)
    return tg.send_message(chat_id, b["text"], html, kb), None


async def send_test(tg: TelegramClient, bid: int, admin_id: int) -> None:
    row = await db.read(lambda c: db.one(c.execute("SELECT * FROM miniapp_broadcasts WHERE id=?", (bid,))))
    if not row or row["admin_id"] != admin_id:
        raise BroadcastError("not_found", "Broadcast topilmadi", 404)
    photo = Path(row["photo_path"]) if row["photo_path"] else None
    try:
        await asyncio.to_thread(_send, tg, admin_id, row, photo, _keyboard(json.loads(row["buttons"] or "[]")))
    except TelegramError as e:
        raise BroadcastError("telegram_error", f"Test yuborilmadi: {e.description}", 400)


async def confirm(tg: TelegramClient, bid: int, admin_id: int) -> dict:
    def tx(c):
        if c.execute("SELECT 1 FROM miniapp_broadcasts WHERE status='running'").fetchone():
            return "busy"
        cur = c.execute("UPDATE miniapp_broadcasts SET status='running', started_at=? WHERE id=? AND admin_id=? AND status='draft'",
                        (int(time.time()), bid, admin_id))
        return "ok" if cur.rowcount == 1 else "bad_state"

    r = await db.write(tx)
    if r == "busy":
        raise BroadcastError("busy", "Boshqa broadcast hozir yuborilmoqda", 409)
    if r == "bad_state":
        raise BroadcastError("bad_state", "Broadcast topilmadi yoki allaqachon tasdiqlangan", 409)
    _cancel.discard(bid)
    _tasks[bid] = asyncio.create_task(_run(tg, bid))
    return await get(bid)


async def cancel(bid: int, admin_id: int) -> dict:
    row = await db.read(lambda c: db.one(c.execute("SELECT status, admin_id FROM miniapp_broadcasts WHERE id=?", (bid,))))
    if not row or row["admin_id"] != admin_id:
        raise BroadcastError("not_found", "Broadcast topilmadi", 404)
    if row["status"] == "draft":
        await db.write(lambda c: c.execute("UPDATE miniapp_broadcasts SET status='cancelled', finished_at=? WHERE id=? AND status='draft'", (int(time.time()), bid)))
    elif row["status"] == "running":
        _cancel.add(bid)  # picked up by the sender loop within one iteration
    else:
        raise BroadcastError("bad_state", "Bu broadcastni bekor qilib bo'lmaydi", 409)
    return await get(bid)


async def _flush(bid: int, sent: int, failed: int, blocked: int) -> None:
    await db.write(lambda c: c.execute("UPDATE miniapp_broadcasts SET sent=?, failed=?, blocked=? WHERE id=?", (sent, failed, blocked, bid)))


async def _run(tg: TelegramClient, bid: int) -> None:
    sent = failed = blocked = 0
    status = "done"
    try:
        row = await db.read(lambda c: db.one(c.execute("SELECT * FROM miniapp_broadcasts WHERE id=?", (bid,))))
        user_ids = await db.read(lambda c: [r[0] for r in c.execute("SELECT user_id FROM users WHERE is_blocked=0 ORDER BY user_id")])
        await db.write(lambda c: c.execute("UPDATE miniapp_broadcasts SET total=? WHERE id=?", (len(user_ids), bid)))
        kb = _keyboard(json.loads(row["buttons"] or "[]"))
        photo: Path | str | None = Path(row["photo_path"]) if row["photo_path"] else None

        for i, uid in enumerate(user_ids, 1):
            if bid in _cancel:
                status = "cancelled"
                break
            for attempt in range(3):
                try:
                    _, file_id = await asyncio.to_thread(_send, tg, uid, row, photo, kb)
                    if file_id:
                        photo = file_id  # upload once, reuse Telegram's file_id for everyone else
                    sent += 1
                    break
                except TelegramError as e:
                    if e.retry_after is not None and attempt < 2:
                        await asyncio.sleep(min(e.retry_after, 60))
                        continue
                    if e.code == 403:
                        blocked += 1
                        await db.write(lambda c, u=uid: c.execute("UPDATE users SET is_blocked=1 WHERE user_id=?", (u,)))
                    elif e.code == 401:
                        raise  # token problem: stop everything
                    else:
                        failed += 1
                    break
            if i % 20 == 0:
                await _flush(bid, sent, failed, blocked)
            await asyncio.sleep(SEND_DELAY)
    except asyncio.CancelledError:
        status = "interrupted"
        raise
    except Exception:
        log.exception("broadcast %s crashed", bid)
        status = "failed"
    finally:
        try:
            await db.write(lambda c: c.execute(
                "UPDATE miniapp_broadcasts SET status=?, sent=?, failed=?, blocked=?, finished_at=? WHERE id=?",
                (status, sent, failed, blocked, int(time.time()), bid)))
        finally:
            _cancel.discard(bid)
            _tasks.pop(bid, None)


async def mark_interrupted_on_startup() -> None:
    await db.write(lambda c: c.execute(
        "UPDATE miniapp_broadcasts SET status='interrupted', finished_at=? WHERE status='running'", (int(time.time()),)))
