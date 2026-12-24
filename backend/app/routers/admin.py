"""Admin API. Every route re-checks the admin role on the server (hiding UI buttons is not security)."""
from __future__ import annotations

import asyncio
import json
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from pydantic import BaseModel

from .. import admin_repo, broadcast, channels, db
from ..config import get_settings
from ..deps import Auth, ApiError, admin, get_tg, super_admin
from ..security import limiter
from ..telegram import TelegramError

router = APIRouter(prefix="/api/admin")
MAX_PHOTO = 5 * 1024 * 1024


class StatusIn(BaseModel):
    status: str


def _guard(auth: Auth) -> None:
    if not limiter.allow(f"admin:{auth.user_id}", 120):
        raise ApiError(429, "rate_limited", "Juda ko'p so'rov")


@router.get("/dashboard")
async def dashboard(auth: Auth = Depends(super_admin)):
    _guard(auth)
    return await admin_repo.dashboard()


# --------------------------------------------------------------------- users
@router.get("/users")
async def users(q: str | None = None, status: str = "all", page: int = 1, page_size: int = 25, auth: Auth = Depends(super_admin)):
    _guard(auth)
    return await admin_repo.list_users(q, status if status in {"all", "active", "blocked"} else "all", page, page_size)


async def _toggle_block(user_id: int, blocked: bool, auth: Auth) -> dict:
    _guard(auth)
    s = get_settings()
    if blocked and (user_id == auth.user_id or user_id in s.admin_ids):
        raise ApiError(400, "protected", "Super adminni yoki o'zingizni bloklab bo'lmaydi")
    if not await admin_repo.set_blocked(user_id, blocked):
        raise ApiError(404, "not_found", "Foydalanuvchi topilmadi")
    await admin_repo.audit(auth.user_id, "block" if blocked else "unblock", str(user_id))
    return {"user_id": user_id, "is_blocked": blocked}


@router.post("/users/{user_id}/block")
async def block(user_id: int, auth: Auth = Depends(super_admin)):
    return await _toggle_block(user_id, True, auth)


@router.post("/users/{user_id}/unblock")
async def unblock(user_id: int, auth: Auth = Depends(super_admin)):
    return await _toggle_block(user_id, False, auth)


# ------------------------------------------------------------------ requests
@router.get("/requests")
async def requests_list(status: str | None = None, page: int = 1, page_size: int = 25, auth: Auth = Depends(admin)):
    _guard(auth)
    return await admin_repo.list_requests(status, page, page_size)


@router.get("/requests/{rid}")
async def request_one(rid: int, auth: Auth = Depends(admin)):
    r = await admin_repo.get_request(rid)
    if not r:
        raise ApiError(404, "not_found", "So'rov topilmadi")
    return r


@router.post("/requests/{rid}/status")
async def request_status(rid: int, body: StatusIn, auth: Auth = Depends(super_admin)):
    _guard(auth)
    if body.status not in admin_repo.REQUEST_STATUSES:
        raise ApiError(422, "validation_error", f"status: {', '.join(admin_repo.REQUEST_STATUSES)}")
    if not await admin_repo.set_request_status(rid, body.status, auth.user_id):
        raise ApiError(404, "not_found", "So'rov topilmadi")
    await admin_repo.audit(auth.user_id, "request_status", f"{rid}:{body.status}")
    return await admin_repo.get_request(rid)


# ------------------------------------------------------------------ channels
@router.get("/channels")
async def channels_list(auth: Auth = Depends(super_admin)):
    _guard(auth)
    tg = get_tg()
    rows = await db.read(lambda c: db.rows(c.execute("SELECT id, chat_id, title, is_mandatory, created_at FROM channels ORDER BY id")))

    async def probe(row: dict) -> dict:
        ref = channels.normalize_channel_reference(row["chat_id"]) or row["chat_id"]
        item = {**row, "is_mandatory": bool(row["is_mandatory"]), "url": channels.subscribe_url(ref),
                "status": "ok", "members": None, "bot_is_admin": None, "username": None, "error": None}
        try:
            chat = await asyncio.to_thread(tg.get_chat, ref)
            item["username"] = chat.get("username")
            item["members"] = await asyncio.to_thread(tg.get_chat_member_count, ref)
            me = await asyncio.to_thread(tg.get_me)
            m = await asyncio.to_thread(tg.get_chat_member, ref, me["id"])
            item["bot_is_admin"] = m.get("status") in {"administrator", "creator"}
            if not item["bot_is_admin"]:
                item["status"] = "bot_not_admin"
        except TelegramError as e:
            item["status"] = "error"
            item["error"] = e.description[:120]
        return item

    return {"items": await asyncio.gather(*(probe(r) for r in rows))}


# -------------------------------------------------------------------- trends
@router.get("/trends")
async def trends(auth: Auth = Depends(admin)):
    _guard(auth)
    return await admin_repo.trends()


# ------------------------------------------------------------------ settings
@router.get("/settings")
async def settings_info(request: Request, auth: Auth = Depends(super_admin)):
    _guard(auth)
    s = get_settings()
    bot_info = None
    try:
        bot_info = await asyncio.to_thread(get_tg().get_me)
    except TelegramError:
        pass
    proto = request.headers.get("x-forwarded-proto", request.url.scheme)
    security = {"https": proto == "https", "initdata_max_age": s.initdata_max_age, "stream_token_ttl": s.stream_token_ttl,
                "rate_limit_ip_per_min": s.rate_limit_per_min, "rate_limit_user_per_min": s.rate_limit_user_per_min,
                "cors_origins": list(s.allowed_origins), "enforce_subscription": s.enforce_subscription,
                "admin_checked_on_server": True, "bot_token_exposed_to_frontend": False,
                "docs_enabled": s.is_dev, "bot_reachable": bot_info is not None}
    return await admin_repo.system_info(security, bot_info)


# ----------------------------------------------------------------- broadcast
def _err(e: broadcast.BroadcastError):
    return ApiError(e.status, e.code, e.message)


@router.post("/broadcast")
async def broadcast_create(text: str = Form(..., max_length=4096), parse_html: bool = Form(False), buttons: str = Form("[]"),
                           photo: UploadFile | None = File(None), auth: Auth = Depends(super_admin)):
    _guard(auth)
    try:
        btns = broadcast.validate_buttons(json.loads(buttons))
    except (ValueError, AttributeError, TypeError):
        raise ApiError(422, "invalid_button", "buttons noto'g'ri JSON")
    except broadcast.BroadcastError as e:
        raise _err(e)

    photo_path: Path | None = None
    if photo is not None and photo.filename:
        data = await photo.read(MAX_PHOTO + 1)
        if len(data) > MAX_PHOTO:
            raise ApiError(413, "photo_too_large", "Rasm 5 MB dan kichik bo'lishi kerak")
        if data[:3] == b"\xff\xd8\xff":
            ext = "jpg"
        elif data[:8] == b"\x89PNG\r\n\x1a\n":
            ext = "png"
        else:
            raise ApiError(415, "photo_type", "Faqat JPEG yoki PNG")
        d = get_settings().upload_dir
        d.mkdir(parents=True, exist_ok=True)
        photo_path = d / f"broadcast-{uuid.uuid4().hex}.{ext}"
        photo_path.write_bytes(data)
    try:
        b = await broadcast.create_draft(auth.user_id, text, parse_html, btns, photo_path)
    except broadcast.BroadcastError as e:
        if photo_path:
            photo_path.unlink(missing_ok=True)
        raise _err(e)
    await admin_repo.audit(auth.user_id, "broadcast_draft", str(b["id"]))
    return b


@router.get("/broadcast")
async def broadcast_list(auth: Auth = Depends(super_admin)):
    return {"items": await broadcast.list_recent()}


@router.get("/broadcast/{bid}")
async def broadcast_get(bid: int, auth: Auth = Depends(super_admin)):
    b = await broadcast.get(bid)
    if not b:
        raise ApiError(404, "not_found", "Broadcast topilmadi")
    return b


@router.post("/broadcast/{bid}/test")
async def broadcast_test(bid: int, auth: Auth = Depends(super_admin)):
    try:
        await broadcast.send_test(get_tg(), bid, auth.user_id)
    except broadcast.BroadcastError as e:
        raise _err(e)
    return {"sent_to": auth.user_id}


@router.post("/broadcast/{bid}/confirm")
async def broadcast_confirm(bid: int, auth: Auth = Depends(super_admin)):
    try:
        b = await broadcast.confirm(get_tg(), bid, auth.user_id)
    except broadcast.BroadcastError as e:
        raise _err(e)
    await admin_repo.audit(auth.user_id, "broadcast_confirm", str(bid))
    return b


@router.post("/broadcast/{bid}/cancel")
async def broadcast_cancel(bid: int, auth: Auth = Depends(super_admin)):
    try:
        b = await broadcast.cancel(bid, auth.user_id)
    except broadcast.BroadcastError as e:
        raise _err(e)
    await admin_repo.audit(auth.user_id, "broadcast_cancel", str(bid))
    return b
