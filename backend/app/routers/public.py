"""Public / authenticated API for the Mini App."""
from __future__ import annotations

import asyncio
import time
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel

from .. import channels, repo
from ..config import get_settings
from ..db import read
from ..deps import Auth, ApiError, current_user, get_tg, member
from ..i18n import LANGS, get_locales
from ..security import AuthError, limiter, make_stream_token, verify_stream_token
from ..stream import RangeNotSatisfiable, build_stream, guess_mime
from ..telegram import TelegramError

router = APIRouter(prefix="/api")
Sort = Literal["new", "rating", "year", "popular", "title", "relevance"]


class LanguageIn(BaseModel):
    language: Literal["uz", "ru", "en"]


@router.get("/health")
async def health():
    try:
        await read(lambda c: c.execute("SELECT 1").fetchone())
        db_ok = True
    except Exception:
        db_ok = False
    return {"status": "ok" if db_ok else "degraded", "db": db_ok, "time": int(time.time())}


@router.get("/me")
async def me(auth: Auth = Depends(current_user)):
    s = get_settings()
    stats = await repo.profile_stats(auth.user_id)
    missing = []
    if s.enforce_subscription and auth.role is None:
        missing = await channels.unsubscribed(get_tg(), auth.user_id)
    u = auth.tg_user
    return {
        "user_id": auth.user_id,
        "first_name": u.get("first_name"), "last_name": u.get("last_name"),
        "full_name": auth.db_user.get("full_name"), "username": auth.db_user.get("username"),
        "photo_url": u.get("photo_url"),
        "language": auth.lang, "is_admin": auth.role is not None, "role": auth.role,
        "member_since": auth.db_user.get("created_at"),
        "stats": stats,
        "subscription": {"ok": not missing, "missing": missing},
    }


@router.post("/me/language")
async def set_language(body: LanguageIn, auth: Auth = Depends(current_user)):
    await repo.set_language(auth.user_id, body.language)  # same column the bot reads
    return {"language": body.language}


@router.post("/subscription/check")
async def subscription_check(auth: Auth = Depends(current_user)):
    missing = [] if auth.role else await channels.unsubscribed(get_tg(), auth.user_id, fresh=True)
    return {"ok": not missing, "missing": missing}


@router.get("/genres")
async def genres(auth: Auth = Depends(current_user)):
    return {"items": (await repo.facets())["genres"]}


@router.get("/countries")
async def countries(auth: Auth = Depends(current_user)):
    f = await repo.facets()
    return {"items": f["countries"], "years": f["years"]}


@router.get("/home")
async def home(auth: Auth = Depends(member)):
    return await repo.home(auth.user_id)


@router.get("/movies")
async def movies(
    auth: Auth = Depends(member),
    page: int = Query(1, ge=1, le=10000), page_size: int = Query(20, ge=1, le=50),
    genre: str | None = Query(None, max_length=40, pattern=r"^[a-z_]+$"),
    country: str | None = Query(None, max_length=40, pattern=r"^[a-z_]+$"),
    year: int | None = Query(None, ge=1800, le=2200),
    sort: Sort = "new", trending: bool = False,
):
    return await repo.list_movies(auth.user_id, page=page, page_size=page_size, genre=genre, country=country,
                                  year=year, sort="new" if sort == "relevance" else sort, trending=trending)


@router.get("/trending")
async def trending(auth: Auth = Depends(member), page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=50)):
    return await repo.list_movies(auth.user_id, page=page, page_size=page_size, trending=True, sort="new")


@router.get("/search")
async def search(auth: Auth = Depends(member), q: str = Query(..., min_length=1, max_length=80),
                 page: int = Query(1, ge=1, le=10000), page_size: int = Query(20, ge=1, le=50)):
    return await repo.list_movies(auth.user_id, page=page, page_size=page_size, q=q, sort="relevance")


@router.get("/movies/{code}")
async def movie(code: int, auth: Auth = Depends(member)):
    m = await repo.get_movie(auth.user_id, code)
    if not m:
        raise ApiError(404, "not_found", "Kino topilmadi")
    return m


@router.get("/favorites")
async def favorites(auth: Auth = Depends(member), page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=50)):
    return await repo.list_favorites(auth.user_id, page, page_size)


@router.post("/favorites/{movie_code}")
async def add_favorite(movie_code: int, auth: Auth = Depends(member)):
    added = await repo.add_favorite(auth.user_id, movie_code)
    if added is None:
        raise ApiError(404, "not_found", "Kino topilmadi")
    return {"is_favorite": True, "added": added, "likes_count": await repo.likes_count(movie_code)}


@router.delete("/favorites/{movie_code}")
async def remove_favorite(movie_code: int, auth: Auth = Depends(member)):
    removed = await repo.remove_favorite(auth.user_id, movie_code)
    return {"is_favorite": False, "removed": removed, "likes_count": await repo.likes_count(movie_code)}


# ------------------------------------------------------------------ video
@router.get("/movies/{code}/stream-info")
async def stream_info(code: int, auth: Auth = Depends(member)):
    """Probes whether Telegram lets us fetch this file, and issues a short-lived signed link."""
    movie_raw = await repo.get_movie_raw(code)
    if not movie_raw:
        raise ApiError(404, "not_found", "Kino topilmadi")
    s = get_settings()
    try:
        f = await asyncio.to_thread(get_tg().get_file, movie_raw["file_id"])
    except TelegramError as e:
        return {"streamable": False, "reason": "too_big" if e.too_big else "unavailable"}
    if not f.get("file_path"):
        return {"streamable": False, "reason": "unavailable"}
    token = make_stream_token(s.secret_key, auth.user_id, code, s.stream_token_ttl)
    return {"streamable": True, "url": f"/api/movies/{code}/stream?t={token}", "expires_in": s.stream_token_ttl,
            "size": f.get("file_size"), "mime": guess_mime(f["file_path"])}


@router.get("/movies/{code}/stream")
async def stream(code: int, request: Request, t: str = Query(..., max_length=120)):
    s = get_settings()
    try:
        uid = verify_stream_token(s.secret_key, t, code)
    except AuthError as e:
        raise ApiError(401, e.code, e.message)
    if not limiter.allow(f"stream:{uid}", 600):
        raise ApiError(429, "rate_limited", "Too many requests")
    user = await repo.get_user(uid)
    if not user or user["is_blocked"]:
        raise ApiError(403, "blocked", "Forbidden")
    movie_raw = await repo.get_movie_raw(code)
    if not movie_raw:
        raise ApiError(404, "not_found", "Kino topilmadi")
    tg = get_tg()
    try:
        f = await asyncio.to_thread(tg.get_file, movie_raw["file_id"])
        res = await asyncio.to_thread(build_stream, tg, f["file_path"], f.get("file_size"), request.headers.get("range"))
    except RangeNotSatisfiable as e:
        return Response(status_code=416, headers={"Content-Range": f"bytes */{e.size or 0}"})
    except TelegramError as e:
        raise ApiError(413 if e.too_big else 502, "too_big" if e.too_big else "upstream_error", "Video hozir mavjud emas")
    except KeyError:
        raise ApiError(502, "upstream_error", "Video hozir mavjud emas")
    return StreamingResponse(res.body, status_code=res.status, headers=res.headers)


@router.post("/movies/{code}/telegram")
async def send_to_telegram(code: int, auth: Auth = Depends(member)):
    """Sends the movie card (video + caption + like button) to the user's own bot chat, like the bot does."""
    if not limiter.allow(f"sendtg:{auth.user_id}", 10):
        raise ApiError(429, "rate_limited", "Biroz kuting")
    m = await repo.get_movie_raw(code)
    if not m:
        raise ApiError(404, "not_found", "Kino topilmadi")
    loc = get_locales()
    lang = auth.lang if auth.lang in LANGS else "uz"
    likes = await repo.likes_count(code)
    markup = {"inline_keyboard": [[{"text": loc.get(lang, "movie-like-button", count=likes), "callback_data": f"like:{code}"}]]}
    try:
        await asyncio.to_thread(get_tg().send_video, auth.user_id, m["file_id"], loc.movie_caption(lang, m), markup)
    except TelegramError as e:
        if e.code == 403:
            raise ApiError(409, "bot_blocked", "Botni ishga tushiring: botda /start bosing")
        raise ApiError(502, "telegram_error", "Telegramga yuborib bo'lmadi")
    return {"sent": True}
