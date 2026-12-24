"""Queries against the bot's tables (users, movies, likes, requests, admins ...).

Nothing is copied or cached as data: every call reads the live shared database.
"""
from __future__ import annotations

import asyncio
import time
from typing import Any

from . import db
from .config import get_settings
from .i18n import LANGS, get_locales

MAX_PAGE_SIZE = 50
SORTS = {
    "new": "m.created_at DESC, m.code DESC",
    "rating": "COALESCE(m.rating,0) DESC, m.code DESC",
    "year": "COALESCE(m.year,0) DESC, m.code DESC",
    "popular": "likes_count DESC, COALESCE(m.rating,0) DESC, m.code DESC",
    "title": "PYLOWER(m.title) ASC, m.code ASC",
}
_SELECT = """
SELECT m.code, m.title, m.genre, m.country, m.year, m.rating, m.description, m.created_at, m.is_trending,
       (SELECT COUNT(*) FROM likes l WHERE l.movie_code = m.code) AS likes_count,
       EXISTS(SELECT 1 FROM likes l2 WHERE l2.movie_code = m.code AND l2.user_id = ?) AS is_favorite,
       p.url AS poster_url
FROM movies m LEFT JOIN movie_posters p ON p.movie_code = m.code
"""


def now() -> int:
    return int(time.time())


# ---------------------------------------------------------------- users
async def get_user(uid: int) -> dict | None:
    return await db.read(lambda c: db.one(c.execute("SELECT * FROM users WHERE user_id=?", (uid,))))


async def login_user(uid: int, username: str | None, full_name: str, lang_hint: str | None) -> dict:
    """Return the user row; create it (like the bot's /start) if the person never started the bot."""
    def tx(c):
        row = db.one(c.execute("SELECT * FROM users WHERE user_id=?", (uid,)))
        if row is None:
            lang = lang_hint if lang_hint in LANGS else "uz"
            c.execute("INSERT INTO users (user_id, username, full_name, language, created_at) VALUES (?,?,?,?,?)",
                      (uid, username, full_name, lang, now()))
            row = db.one(c.execute("SELECT * FROM users WHERE user_id=?", (uid,)))
        return row

    return await db.write(tx)


_seen_day: dict[int, str] = {}


async def touch_activity(uid: int, username: str | None, full_name: str) -> None:
    """Once per user per day: record Mini App activity + refresh name/username (like the bot's add_user)."""
    from datetime import datetime

    day = datetime.now(get_settings().zone).date().isoformat()
    if _seen_day.get(uid) == day:
        return

    def tx(c):
        c.execute("INSERT OR IGNORE INTO miniapp_activity (user_id, day, first_seen) VALUES (?,?,?)", (uid, day, now()))
        c.execute("UPDATE users SET username=?, full_name=? WHERE user_id=? AND (IFNULL(username,'')<>IFNULL(?,'') OR IFNULL(full_name,'')<>IFNULL(?,''))",
                  (username, full_name, uid, username, full_name))

    await db.write(tx)
    if len(_seen_day) > 50000:
        _seen_day.clear()
    _seen_day[uid] = day


async def set_language(uid: int, lang: str) -> None:
    await db.write(lambda c: c.execute("UPDATE users SET language=? WHERE user_id=?", (lang, uid)))


async def role_of(uid: int) -> str | None:
    """'super' = ADMIN_IDS (.env), 'limited' = row in `admins` — identical to the bot's own logic."""
    if uid in get_settings().admin_ids:
        return "super"
    row = await db.read(lambda c: c.execute("SELECT 1 FROM admins WHERE user_id=?", (uid,)).fetchone())
    return "limited" if row else None


async def profile_stats(uid: int) -> dict:
    def q(c):
        fav = c.execute("SELECT COUNT(*) FROM likes WHERE user_id=?", (uid,)).fetchone()[0]
        req = c.execute("SELECT COUNT(*) FROM requests WHERE user_id=?", (uid,)).fetchone()[0]
        return {"favorites": fav, "requests": req}

    return await db.read(q)


# --------------------------------------------------------------- movies
def _where(genre, country, year, trending, q) -> tuple[str, list[Any]]:
    conds: list[str] = []
    params: list[Any] = []
    if genre:
        conds.append("m.genre = ?"); params.append(genre)
    if country:
        conds.append("m.country = ?"); params.append(country)
    if year:
        conds.append("m.year = ?"); params.append(year)
    if trending:
        conds.append("m.is_trending = 1")
    if q:
        loc = get_locales()
        needle = q.casefold()
        esc = needle.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        parts = ["PYLOWER(m.title) LIKE ? ESCAPE '\\'", "PYLOWER(m.genre) LIKE ? ESCAPE '\\'", "PYLOWER(m.country) LIKE ? ESCAPE '\\'"]
        params += [f"%{esc}%"] * 3
        if q.isdigit():
            parts.append("m.code = ?"); params.append(int(q))
            if len(q) == 4:
                parts.append("m.year = ?"); params.append(int(q))
        for col, prefix in (("genre", "genre-"), ("country", "country-")):
            keys = loc.match_keys(prefix, q)
            if keys:
                parts.append(f"m.{col} IN ({','.join('?' * len(keys))})"); params += keys
        conds.append("(" + " OR ".join(parts) + ")")
    return (" WHERE " + " AND ".join(conds)) if conds else "", params


def _clean_q(q: str | None) -> str | None:
    q = (q or "").strip()[:80]
    return q or None


async def list_movies(uid: int, *, page: int = 1, page_size: int = 20, genre: str | None = None,
                      country: str | None = None, year: int | None = None, sort: str = "new",
                      trending: bool = False, q: str | None = None) -> dict:
    page = max(1, page)
    page_size = max(1, min(MAX_PAGE_SIZE, page_size))
    q = _clean_q(q)
    where, wparams = _where(genre, country, year, trending, q)
    order_params: list[Any] = []
    if q and sort == "relevance":
        order = "CASE WHEN m.code = ? THEN 0 WHEN PYLOWER(m.title) LIKE ? ESCAPE '\\' THEN 1 ELSE 2 END, COALESCE(m.rating,0) DESC, m.code DESC"
        esc = q.casefold().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        order_params = [int(q) if q.isdigit() else -1, f"{esc}%"]
    else:
        order = SORTS.get(sort, SORTS["new"])

    def tx(c):
        total = c.execute(f"SELECT COUNT(*) FROM movies m{where}", wparams).fetchone()[0]
        items = db.rows(c.execute(
            f"{_SELECT}{where} ORDER BY {order} LIMIT ? OFFSET ?",
            [uid, *wparams, *order_params, page_size, (page - 1) * page_size]))
        return total, items

    total, items = await db.read(tx)
    return _page(items, total, page, page_size)


def _page(items: list[dict], total: int, page: int, page_size: int) -> dict:
    for it in items:
        it["is_trending"] = bool(it["is_trending"])
        it["is_favorite"] = bool(it["is_favorite"])
    return {"items": items, "total": total, "page": page, "page_size": page_size,
            "has_more": page * page_size < total}


async def get_movie(uid: int, code: int) -> dict | None:
    def q(c):
        return db.one(c.execute(f"{_SELECT} WHERE m.code = ?", (uid, code)))

    m = await db.read(q)
    if m:
        m["is_trending"] = bool(m["is_trending"])
        m["is_favorite"] = bool(m["is_favorite"])
    return m


async def get_movie_raw(code: int) -> dict | None:
    """Internal only (contains file_id) — never returned to clients."""
    return await db.read(lambda c: db.one(c.execute("SELECT * FROM movies WHERE code=?", (code,))))


async def list_favorites(uid: int, page: int = 1, page_size: int = 20) -> dict:
    page = max(1, page)
    page_size = max(1, min(MAX_PAGE_SIZE, page_size))

    def tx(c):
        total = c.execute("SELECT COUNT(*) FROM likes l JOIN movies m ON m.code=l.movie_code WHERE l.user_id=?", (uid,)).fetchone()[0]
        items = db.rows(c.execute(
            f"{_SELECT} JOIN likes lf ON lf.movie_code = m.code AND lf.user_id = ? "
            "ORDER BY lf.created_at DESC LIMIT ? OFFSET ?", (uid, uid, page_size, (page - 1) * page_size)))
        return total, items

    total, items = await db.read(tx)
    return _page(items, total, page, page_size)


async def add_favorite(uid: int, code: int) -> bool | None:
    """True=added, False=already liked, None=movie missing. Uses the bot's own `likes` table."""
    def tx(c):
        if c.execute("SELECT 1 FROM movies WHERE code=?", (code,)).fetchone() is None:
            return None
        cur = c.execute("INSERT OR IGNORE INTO likes (user_id, movie_code, created_at) VALUES (?,?,?)", (uid, code, now()))
        return cur.rowcount == 1

    return await db.write(tx)


async def remove_favorite(uid: int, code: int) -> bool:
    return await db.write(lambda c: c.execute("DELETE FROM likes WHERE user_id=? AND movie_code=?", (uid, code)).rowcount > 0)


async def likes_count(code: int) -> int:
    return await db.read(lambda c: c.execute("SELECT COUNT(*) FROM likes WHERE movie_code=?", (code,)).fetchone()[0])


async def facets() -> dict:
    """Genres/countries/years that actually exist in the live data + all known labels from the bot's locales."""
    def q(c):
        g = {r[0]: r[1] for r in c.execute("SELECT genre, COUNT(*) FROM movies GROUP BY genre")}
        k = {r[0]: r[1] for r in c.execute("SELECT country, COUNT(*) FROM movies GROUP BY country")}
        y = [r[0] for r in c.execute("SELECT DISTINCT year FROM movies WHERE year IS NOT NULL ORDER BY year DESC")]
        return g, k, y

    g, k, years = await db.read(q)
    loc = get_locales()

    def build(counts: dict, prefix: str) -> list[dict]:
        keys = list(dict.fromkeys(loc.keys_with_prefix(prefix) + list(counts)))
        return [{"key": key, "labels": loc.labels(prefix, key), "count": counts.get(key, 0)} for key in keys]

    return {"genres": build(g, "genre-"), "countries": build(k, "country-"), "years": years}


async def home(uid: int) -> dict:
    featured, trending, latest, popular, fac = await asyncio.gather(
        list_movies(uid, page_size=5, sort="rating", trending=True),
        list_movies(uid, page_size=12, sort="new", trending=True),
        list_movies(uid, page_size=12, sort="new"),
        list_movies(uid, page_size=12, sort="popular"),
        facets(),
    )
    if not featured["items"]:  # no trending yet -> best rated overall
        featured = await list_movies(uid, page_size=5, sort="rating")
    return {"featured": featured["items"], "trending": trending["items"], "latest": latest["items"],
            "popular": popular["items"], "genres": [g for g in fac["genres"] if g["count"] > 0]}
