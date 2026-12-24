"""Proves the Mini App backend and the bot really share ONE database safely."""
import sqlite3
import time
from pathlib import Path

import pytest

from app import migrate
from conftest import PROJECT

BOT_SCHEMA = None


def _counts(path):
    c = sqlite3.connect(path)
    r = {t: c.execute(f"select count(*) from {t}").fetchone()[0] for t in ("users", "movies", "likes", "requests", "channels", "admins", "settings")}
    c.close()
    return r


def test_migration_preserves_data_and_is_idempotent(tmp_path, monkeypatch, fake_tg):
    # build env manually so we can look at the DB BEFORE the migration
    import shutil
    from conftest import TOKEN, SUPER_ID
    bot = tmp_path / "bot"; (bot / "data").mkdir(parents=True); shutil.copytree(PROJECT / "bot" / "locales", bot / "locales")
    shutil.copy("/home/claude/original_database.db", bot / "data" / "database.db")
    for k, v in dict(BOT_DIR=str(bot), BOT_TOKEN=TOKEN, ADMIN_IDS=str(SUPER_ID), DB_PATH="data/database.db").items():
        monkeypatch.setenv(k, v)
    from app import config
    config.get_settings.cache_clear()
    before = _counts(bot / "data" / "database.db")
    rep = migrate.migrate()
    assert rep["applied"] and rep["journal_mode"] == "wal" and Path(rep["backup"]).exists()
    assert _counts(bot / "data" / "database.db") == {**before, "settings": before["settings"] + 1}  # only our version marker added
    # backup is a faithful copy of the pre-migration state
    assert _counts(rep["backup"]) == before
    rep2 = migrate.migrate()
    assert rep2["applied"] is False and rep2["backup"] is None
    assert _counts(bot / "data" / "database.db")["users"] == before["users"]
    config.get_settings.cache_clear()


def test_refuses_to_create_new_database(tmp_path, monkeypatch):
    from conftest import TOKEN
    monkeypatch.setenv("BOT_DIR", str(tmp_path)); monkeypatch.setenv("BOT_TOKEN", TOKEN); monkeypatch.setenv("DB_PATH", "data/nope.db")
    from app import config
    config.get_settings.cache_clear()
    with pytest.raises(RuntimeError):
        migrate.migrate()
    assert not (tmp_path / "data" / "nope.db").exists()
    config.get_settings.cache_clear()


def test_refuses_foreign_database(tmp_path, monkeypatch):
    from conftest import TOKEN
    (tmp_path / "data").mkdir()
    sqlite3.connect(tmp_path / "data" / "x.db").execute("create table foo(a)").connection.commit()
    monkeypatch.setenv("BOT_DIR", str(tmp_path)); monkeypatch.setenv("BOT_TOKEN", TOKEN); monkeypatch.setenv("DB_PATH", "data/x.db")
    from app import config
    config.get_settings.cache_clear()
    with pytest.raises(RuntimeError):
        migrate.migrate()
    config.get_settings.cache_clear()


def test_bot_sql_still_works_after_migration(env):
    """Replays the exact statements bot/db/database.py runs (add_request, add_movie, add_like, delete_movie, SCHEMA...)."""
    c = sqlite3.connect(env.db_path, timeout=10)
    c.row_factory = sqlite3.Row
    # the bot re-runs its whole SCHEMA on every start (CREATE TABLE IF NOT EXISTS ...)
    src = (PROJECT / "bot" / "db" / "database.py").read_text(encoding="utf-8")
    schema = src.split('SCHEMA = """')[1].split('"""')[0]
    c.executescript(schema)
    # add_request: no status column in the INSERT -> default 'new'
    c.execute("INSERT INTO requests (user_id, movie_name, created_at) VALUES (?, ?, ?)", (1, "Bot request", int(time.time()))); c.commit()
    assert c.execute("select status from requests where movie_name='Bot request'").fetchone()[0] == "new"
    # add_movie / add_like / delete_movie
    c.execute("""INSERT INTO movies (code, title, genre, country, year, rating, description, file_id, created_at, created_by)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""", (905, "T", "action", "usa", 2026, 8.0, "d", "FID", int(time.time()), 1)); c.commit()
    c.execute("INSERT INTO likes (user_id, movie_code, created_at) VALUES (?, ?, ?)", (1, 905, int(time.time()))); c.commit()
    c.execute("DELETE FROM movies WHERE code = ?", (905,)); c.execute("DELETE FROM likes WHERE movie_code = ?", (905,)); c.commit()
    # bot's search/join queries
    c.execute("SELECT m.* FROM movies m JOIN likes l ON l.movie_code = m.code WHERE l.user_id = ?", (1,)).fetchall()
    assert c.execute("pragma journal_mode").fetchone()[0] == "wal"
    c.close()


def test_concurrent_bot_writer_and_backend_reader_no_lock(env):
    """A bot-style writer connection keeps writing while the backend reads: WAL must prevent 'database is locked'."""
    import threading
    from app import db as appdb
    errors = []
    stop = threading.Event()

    def bot_writer():
        c = sqlite3.connect(env.db_path, timeout=10)
        i = 0
        while not stop.is_set():
            try:
                c.execute("INSERT INTO requests (user_id, movie_name, created_at) VALUES (1, ?, ?)", (f"x{i}", int(time.time()))); c.commit(); i += 1
            except sqlite3.Error as e:
                errors.append(e)
        c.close()

    t = threading.Thread(target=bot_writer); t.start()
    try:
        for _ in range(300):
            conn = appdb.connect()
            conn.execute("select count(*) from movies").fetchone(); conn.execute("select count(*) from requests").fetchone(); conn.close()
    finally:
        stop.set(); t.join()
    assert not errors
