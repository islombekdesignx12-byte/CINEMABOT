"""Admin-side queries: dashboard, users, requests, channels, trends, settings."""
from __future__ import annotations

import os
import platform
import shutil
import sqlite3
import time
from datetime import datetime, timedelta
from pathlib import Path

from . import __version__, db
from .config import get_settings

REQUEST_STATUSES = ("new", "in_progress", "done", "rejected")
_started = time.time()


def _tz():
    return get_settings().zone


def _today_start() -> int:
    n = datetime.now(_tz())
    return int(n.replace(hour=0, minute=0, second=0, microsecond=0).timestamp())


def _days(n: int) -> list[str]:
    today = datetime.now(_tz()).date()
    return [(today - timedelta(days=i)).isoformat() for i in range(n - 1, -1, -1)]


def _series(timestamps: list[int], days: list[str]) -> list[dict]:
    counts = dict.fromkeys(days, 0)
    for ts in timestamps:
        d = datetime.fromtimestamp(ts, _tz()).date().isoformat()
        if d in counts:
            counts[d] += 1
    return [{"day": d, "value": counts[d]} for d in days]


async def audit(admin_id: int, action: str, target: str = "") -> None:
    await db.write(lambda c: c.execute("INSERT INTO miniapp_audit (admin_id, action, target, created_at) VALUES (?,?,?,?)",
                                       (admin_id, action, target[:200], int(time.time()))))


# ------------------------------------------------------------------ dashboard
async def dashboard() -> dict:
    days = _days(14)
    since = int(datetime.fromisoformat(days[0]).replace(tzinfo=_tz()).timestamp())
    t0 = _today_start()
    today_key = days[-1]

    def q(c):
        one = lambda sql, p=(): c.execute(sql, p).fetchone()[0]
        out = {
            "users_total": one("SELECT COUNT(*) FROM users"),
            "users_today": one("SELECT COUNT(*) FROM users WHERE created_at>=?", (t0,)),
            "users_blocked": one("SELECT COUNT(*) FROM users WHERE is_blocked=1"),
            "movies_total": one("SELECT COUNT(*) FROM movies"),
            "movies_today": one("SELECT COUNT(*) FROM movies WHERE created_at>=?", (t0,)),
            "likes_total": one("SELECT COUNT(*) FROM likes"),
            "requests_total": one("SELECT COUNT(*) FROM requests"),
            "requests_new": one("SELECT COUNT(*) FROM requests WHERE status='new'"),
            "active_today": one("SELECT COUNT(*) FROM miniapp_activity WHERE day=?", (today_key,)),
            "trending_count": one("SELECT COUNT(*) FROM movies WHERE is_trending=1"),
        }
        trending = db.rows(c.execute(
            "SELECT m.code, m.title, m.year, m.rating, (SELECT COUNT(*) FROM likes l WHERE l.movie_code=m.code) AS likes_count "
            "FROM movies m WHERE m.is_trending=1 ORDER BY m.created_at DESC LIMIT 10"))
        top_liked = db.rows(c.execute(
            "SELECT m.code, m.title, COUNT(l.user_id) AS likes_count FROM movies m JOIN likes l ON l.movie_code=m.code "
            "GROUP BY m.code ORDER BY likes_count DESC, m.code DESC LIMIT 5"))
        genres = db.rows(c.execute("SELECT genre AS key, COUNT(*) AS count FROM movies GROUP BY genre ORDER BY count DESC"))
        new_users = [r[0] for r in c.execute("SELECT created_at FROM users WHERE created_at>=?", (since,))]
        likes = [r[0] for r in c.execute("SELECT created_at FROM likes WHERE created_at>=?", (since,))]
        movies = [r[0] for r in c.execute("SELECT created_at FROM movies WHERE created_at>=?", (since,))]
        active = {r[0]: r[1] for r in c.execute("SELECT day, COUNT(*) FROM miniapp_activity WHERE day>=? GROUP BY day", (days[0],))}
        return out, trending, top_liked, genres, new_users, likes, movies, active

    out, trending, top_liked, genres, nu, lk, mv, active = await db.read(q)
    return {
        **out, "trending": trending, "top_liked": top_liked, "genres": genres,
        "series": {"new_users": _series(nu, days), "likes": _series(lk, days), "movies": _series(mv, days),
                   "active_users": [{"day": d, "value": active.get(d, 0)} for d in days]},
    }


# ---------------------------------------------------------------------- users
async def list_users(q: str | None, status: str, page: int, page_size: int) -> dict:
    page, page_size = max(1, page), max(1, min(100, page_size))
    conds, params = [], []
    q = (q or "").strip().lstrip("@")[:64]
    if q:
        if q.isdigit():
            conds.append("(user_id = ? OR PYLOWER(username) LIKE ? OR PYLOWER(full_name) LIKE ?)")
            params += [int(q), f"%{q.casefold()}%", f"%{q.casefold()}%"]
        else:
            esc = q.casefold().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            conds.append("(PYLOWER(username) LIKE ? ESCAPE '\\' OR PYLOWER(full_name) LIKE ? ESCAPE '\\')")
            params += [f"%{esc}%"] * 2
    if status == "blocked":
        conds.append("is_blocked = 1")
    elif status == "active":
        conds.append("is_blocked = 0")
    where = (" WHERE " + " AND ".join(conds)) if conds else ""

    def tx(c):
        total = c.execute(f"SELECT COUNT(*) FROM users{where}", params).fetchone()[0]
        items = db.rows(c.execute(
            f"SELECT user_id, username, full_name, language, is_blocked, created_at FROM users{where} "
            "ORDER BY created_at DESC, user_id DESC LIMIT ? OFFSET ?", [*params, page_size, (page - 1) * page_size]))
        return total, items

    total, items = await db.read(tx)
    for u in items:
        u["is_blocked"] = bool(u["is_blocked"])
    return {"items": items, "total": total, "page": page, "page_size": page_size, "has_more": page * page_size < total}


async def set_blocked(user_id: int, blocked: bool) -> bool:
    """Same column the bot uses (users.is_blocked). Returns False if the user does not exist."""
    return await db.write(lambda c: c.execute("UPDATE users SET is_blocked=? WHERE user_id=?", (int(blocked), user_id)).rowcount > 0)


# ------------------------------------------------------------------- requests
_REQ_SELECT = ("SELECT r.id, r.user_id, r.movie_name, r.created_at, r.status, r.updated_at, r.handled_by, "
               "u.username, u.full_name FROM requests r LEFT JOIN users u ON u.user_id = r.user_id")


async def list_requests(status: str | None, page: int, page_size: int) -> dict:
    page, page_size = max(1, page), max(1, min(100, page_size))
    where, params = ("", [])
    if status in REQUEST_STATUSES:
        where, params = " WHERE r.status = ?", [status]

    def tx(c):
        total = c.execute(f"SELECT COUNT(*) FROM requests r{where}", params).fetchone()[0]
        items = db.rows(c.execute(f"{_REQ_SELECT}{where} ORDER BY r.id DESC LIMIT ? OFFSET ?",
                                  [*params, page_size, (page - 1) * page_size]))
        counts = {r[0]: r[1] for r in c.execute("SELECT status, COUNT(*) FROM requests GROUP BY status")}
        return total, items, counts

    total, items, counts = await db.read(tx)
    return {"items": items, "total": total, "page": page, "page_size": page_size,
            "has_more": page * page_size < total, "counts": {s: counts.get(s, 0) for s in REQUEST_STATUSES}}


async def get_request(rid: int) -> dict | None:
    return await db.read(lambda c: db.one(c.execute(f"{_REQ_SELECT} WHERE r.id = ?", (rid,))))


async def set_request_status(rid: int, status: str, admin_id: int) -> bool:
    return await db.write(lambda c: c.execute(
        "UPDATE requests SET status=?, updated_at=?, handled_by=? WHERE id=?", (status, int(time.time()), admin_id, rid)).rowcount > 0)


# ------------------------------------------------------------------- trends
async def trends() -> dict:
    def q(c):
        items = db.rows(c.execute(
            "SELECT m.code, m.title, m.year, m.rating, m.genre, m.created_at, "
            "(SELECT COUNT(*) FROM likes l WHERE l.movie_code=m.code) AS likes_count "
            "FROM movies m WHERE m.is_trending=1 ORDER BY m.created_at DESC"))
        pending = db.rows(c.execute(
            "SELECT t.id, t.movie_code, t.requested_by, t.action, t.created_at, m.title, u.full_name, u.username "
            "FROM trend_requests t LEFT JOIN movies m ON m.code=t.movie_code LEFT JOIN users u ON u.user_id=t.requested_by "
            "ORDER BY t.id DESC LIMIT 200"))
        total_movies = c.execute("SELECT COUNT(*) FROM movies").fetchone()[0]
        return items, pending, total_movies

    items, pending, total_movies = await db.read(q)
    return {"items": items, "pending_requests": pending,
            "stats": {"trending": len(items), "total_movies": total_movies,
                      "pending_add": sum(1 for p in pending if p["action"] == "add"),
                      "pending_remove": sum(1 for p in pending if p["action"] == "remove"),
                      "likes_in_trending": sum(i["likes_count"] for i in items)}}


# ------------------------------------------------------------------- settings
async def system_info(security: dict, bot_info: dict | None) -> dict:
    s = get_settings()

    def q(c):
        tables = {}
        for t in ("users", "movies", "likes", "requests", "channels", "admins", "trend_requests",
                  "broadcast_requests", "miniapp_broadcasts", "miniapp_audit"):
            try:
                tables[t] = c.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
            except sqlite3.Error:
                tables[t] = None
        langs = {r[0] or "?": r[1] for r in c.execute("SELECT language, COUNT(*) FROM users GROUP BY language")}
        jm = c.execute("PRAGMA journal_mode").fetchone()[0]
        ver = c.execute("SELECT value FROM settings WHERE key='miniapp_schema_version'").fetchone()
        return tables, langs, jm, ver[0] if ver else None

    tables, langs, jm, ver = await db.read(q)
    du = shutil.disk_usage(s.data_dir)
    backups = sorted(Path(s.backup_dir).glob("*.db"), key=lambda p: p.stat().st_mtime, reverse=True) if Path(s.backup_dir).exists() else []
    return {
        "server": {"version": __version__, "python": platform.python_version(), "uptime_seconds": int(time.time() - _started),
                   "load_avg": list(os.getloadavg()) if hasattr(os, "getloadavg") else None,
                   "disk": {"total": du.total, "used": du.used, "free": du.free}, "timezone": s.tz},
        "database": {"journal_mode": jm, "size_bytes": s.db_path.stat().st_size, "schema_version": ver, "tables": tables,
                     "path_name": s.db_path.name},
        "languages": langs,
        "backups": {"count": len(backups), "latest": {"name": backups[0].name, "at": int(backups[0].stat().st_mtime)} if backups else None},
        "security": security,
        "bot": ({"username": bot_info.get("username"), "name": bot_info.get("first_name")} if bot_info else None),
    }
