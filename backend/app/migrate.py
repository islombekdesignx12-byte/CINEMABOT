"""Safe, idempotent, backwards-compatible migration of the bot's existing database.

Rules: never create a second database, never touch existing data, back up first, only ADD things.
The bot keeps working: it never writes the new columns, and every new column has a default.
"""
from __future__ import annotations

import logging
import sqlite3
import time
from pathlib import Path

from .config import get_settings

log = logging.getLogger("migrate")
SCHEMA_VERSION = 1
VERSION_KEY = "miniapp_schema_version"

REQUEST_COLUMNS = {
    "status": "TEXT NOT NULL DEFAULT 'new'",
    "updated_at": "INTEGER",
    "handled_by": "INTEGER",
}

NEW_TABLES = """
CREATE TABLE IF NOT EXISTS movie_posters (
    movie_code INTEGER PRIMARY KEY,
    url TEXT NOT NULL,
    created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS miniapp_activity (
    user_id INTEGER NOT NULL,
    day TEXT NOT NULL,
    first_seen INTEGER NOT NULL,
    PRIMARY KEY (user_id, day)
);
CREATE TABLE IF NOT EXISTS miniapp_broadcasts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_id INTEGER NOT NULL,
    text TEXT NOT NULL,
    parse_html INTEGER NOT NULL DEFAULT 0,
    buttons TEXT,
    photo_path TEXT,
    status TEXT NOT NULL DEFAULT 'draft',
    total INTEGER NOT NULL DEFAULT 0,
    sent INTEGER NOT NULL DEFAULT 0,
    failed INTEGER NOT NULL DEFAULT 0,
    blocked INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    started_at INTEGER,
    finished_at INTEGER
);
CREATE TABLE IF NOT EXISTS miniapp_audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    target TEXT,
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_movies_created ON movies(created_at);
CREATE INDEX IF NOT EXISTS idx_movies_genre ON movies(genre);
CREATE INDEX IF NOT EXISTS idx_movies_country ON movies(country);
CREATE INDEX IF NOT EXISTS idx_movies_year ON movies(year);
CREATE INDEX IF NOT EXISTS idx_movies_trending ON movies(is_trending);
CREATE INDEX IF NOT EXISTS idx_likes_movie ON likes(movie_code);
CREATE INDEX IF NOT EXISTS idx_users_created ON users(created_at);
CREATE INDEX IF NOT EXISTS idx_requests_user ON requests(user_id);
"""

NEW_TABLE_NAMES = ("movie_posters", "miniapp_activity", "miniapp_broadcasts", "miniapp_audit")
NEW_INDEX_NAMES = (
    "idx_movies_created", "idx_movies_genre", "idx_movies_country", "idx_movies_year",
    "idx_movies_trending", "idx_likes_movie", "idx_users_created", "idx_requests_user", "idx_requests_status",
)


def backup_database(db_path: Path, backup_dir: Path, label: str = "backup") -> Path:
    """Consistent online backup (works with WAL and while the bot is running)."""
    backup_dir.mkdir(parents=True, exist_ok=True)
    dest = backup_dir / f"{label}-{time.strftime('%Y%m%d-%H%M%S')}.db"
    src = sqlite3.connect(str(db_path), timeout=30)
    try:
        dst = sqlite3.connect(str(dest))
        try:
            src.backup(dst)
        finally:
            dst.close()
    finally:
        src.close()
    return dest


def current_version(conn: sqlite3.Connection) -> int:
    try:
        row = conn.execute("SELECT value FROM settings WHERE key=?", (VERSION_KEY,)).fetchone()
        return int(row[0]) if row else 0
    except sqlite3.Error:
        return 0


def migrate() -> dict:
    s = get_settings()
    if not s.db_path.exists():
        # Never silently create a brand-new, empty database next to the bot.
        raise RuntimeError(f"Bot bazasi topilmadi: {s.db_path}. DB_PATH ni tekshiring (yangi baza yaratilmaydi).")

    conn = sqlite3.connect(str(s.db_path), timeout=30, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout = 30000")
    report: dict = {"backup": None, "applied": False, "journal_mode": None}
    try:
        required = {"users", "movies", "likes", "requests", "channels", "admins", "settings"}
        have = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        missing = required - have
        if missing:
            raise RuntimeError(f"Bot bazasida jadvallar yo'q: {sorted(missing)} — bu bot bazasi emas.")

        if current_version(conn) < SCHEMA_VERSION:
            report["backup"] = str(backup_database(s.db_path, s.backup_dir, "pre-miniapp-migration"))
            log.info("Backup: %s", report["backup"])
            conn.execute("BEGIN IMMEDIATE")
            try:
                existing = {r["name"] for r in conn.execute("PRAGMA table_info(requests)")}
                for col, decl in REQUEST_COLUMNS.items():
                    if col not in existing:
                        conn.execute(f"ALTER TABLE requests ADD COLUMN {col} {decl}")
                for stmt in [x.strip() for x in NEW_TABLES.split(";") if x.strip()]:
                    conn.execute(stmt)
                conn.execute("CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status)")
                conn.execute(
                    "INSERT INTO settings (key, value) VALUES (?, ?) "
                    "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                    (VERSION_KEY, str(SCHEMA_VERSION)),
                )
                conn.execute("COMMIT")
            except BaseException:
                conn.execute("ROLLBACK")
                raise
            report["applied"] = True

        # WAL is persistent in the file; the bot also enables it on connect (see bot/db/database.py).
        report["journal_mode"] = conn.execute("PRAGMA journal_mode=WAL").fetchone()[0]
    finally:
        conn.close()
    return report


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    print(migrate())
