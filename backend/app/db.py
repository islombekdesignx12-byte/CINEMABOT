"""SQLite access shared with the bot.

* The bot owns the file; we only open short-lived connections to the SAME path.
* WAL + busy_timeout avoid lock errors while the bot writes.
* Writes run inside BEGIN IMMEDIATE ... COMMIT so they are atomic.
* Everything runs in worker threads so the event loop never blocks.
"""
from __future__ import annotations

import asyncio
import sqlite3
from typing import Any, Callable, TypeVar

from .config import get_settings

T = TypeVar("T")


def _pylower(value: Any) -> str | None:
    return value.casefold() if isinstance(value, str) else value


def connect(path: str | None = None) -> sqlite3.Connection:
    conn = sqlite3.connect(path or str(get_settings().db_path), timeout=15, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout = 15000")
    conn.execute("PRAGMA synchronous = NORMAL")
    conn.create_function("PYLOWER", 1, _pylower, deterministic=True)  # Unicode-aware lower() for search
    return conn


def _run(fn: Callable[[sqlite3.Connection], T], write: bool) -> T:
    conn = connect()
    try:
        if not write:
            return fn(conn)
        conn.execute("BEGIN IMMEDIATE")
        try:
            out = fn(conn)
            conn.execute("COMMIT")
            return out
        except BaseException:
            conn.execute("ROLLBACK")
            raise
    finally:
        conn.close()


async def read(fn: Callable[[sqlite3.Connection], T]) -> T:
    return await asyncio.to_thread(_run, fn, False)


async def write(fn: Callable[[sqlite3.Connection], T]) -> T:
    return await asyncio.to_thread(_run, fn, True)


def rows(cur: sqlite3.Cursor) -> list[dict[str, Any]]:
    return [dict(r) for r in cur.fetchall()]


def one(cur: sqlite3.Cursor) -> dict[str, Any] | None:
    r = cur.fetchone()
    return dict(r) if r is not None else None
