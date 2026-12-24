"""Test harness.

* Works on a COPY of the user's real bot database (never the original).
* Uses a local fake Telegram Bot API server (no network, no real token).
* If the real `fastapi` package is missing (offline sandbox), a minimal stub is installed so the route
  *handler functions* can still be imported and called directly. With real FastAPI installed the stub is skipped.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import shutil
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlencode

import pytest

HERE = Path(__file__).resolve().parent
BACKEND = HERE.parent
PROJECT = BACKEND.parent
sys.path.insert(0, str(BACKEND))

TOKEN = "123456789:TEST_TOKEN_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
SUPER_ID = 8560459628
LIMITED_ID = 5041903465

try:
    import fastapi  # noqa: F401
except ImportError:  # offline sandbox
    sys.path.insert(0, str(HERE / "stubs"))


def make_init_data(user_id: int, token: str = TOKEN, auth_date: int | None = None, **user_extra) -> str:
    user = {"id": user_id, "first_name": "Test", "username": f"u{user_id}", "language_code": "uz", **user_extra}
    fields = {"auth_date": str(int(time.time()) if auth_date is None else auth_date), "query_id": "AAH", "user": json.dumps(user, separators=(",", ":"))}
    dcs = "\n".join(f"{k}={v}" for k, v in sorted(fields.items()))
    secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    fields["hash"] = hmac.new(secret, dcs.encode(), hashlib.sha256).hexdigest()
    return urlencode(fields)


# ------------------------------------------------------------- fake Telegram
class FakeTelegram:
    """Scriptable Bot API + file server."""

    def __init__(self):
        self.file_bytes = bytes((i * 7) % 251 for i in range(1_000_000))
        self.support_range = True
        self.too_big_file_ids: set[str] = set()
        self.send_log: list[tuple[str, dict]] = []
        self.send_behaviour: dict[int, tuple[int, str]] = {}  # chat_id -> (error_code, description)
        self.member_status: dict[tuple[str, int], str] = {}
        self.default_status = "member"
        self.delay = 0.0
        outer = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a): pass

            def _json(self, obj, code=200):
                b = json.dumps(obj).encode()
                self.send_response(code); self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)

            def do_GET(self):
                if "/file/bot" not in self.path:
                    return self._json({"ok": False}, 404)
                data = outer.file_bytes
                rng = self.headers.get("Range")
                if rng and outer.support_range:
                    a, b = rng.replace("bytes=", "").split("-")
                    start = int(a); end = int(b) if b else len(data) - 1
                    end = min(end, len(data) - 1)
                    if start >= len(data):
                        self.send_response(416); self.end_headers(); return
                    body = data[start:end + 1]
                    self.send_response(206)
                    self.send_header("Content-Range", f"bytes {start}-{end}/{len(data)}")
                else:
                    body = data; self.send_response(200)
                self.send_header("Content-Length", str(len(body))); self.end_headers()
                try:
                    self.wfile.write(body)
                except BrokenPipeError:
                    pass

            def do_POST(self):
                n = int(self.headers.get("Content-Length", 0))
                raw = self.rfile.read(n)
                ctype = self.headers.get("Content-Type", "")
                params = json.loads(raw or b"{}") if "json" in ctype else {"_multipart": True}
                method = self.path.rsplit("/", 1)[-1]
                if outer.delay:
                    time.sleep(outer.delay)
                if method == "getFile":
                    if params["file_id"] in outer.too_big_file_ids:
                        return self._json({"ok": False, "error_code": 400, "description": "Bad Request: file is too big"}, 400)
                    return self._json({"ok": True, "result": {"file_id": params["file_id"], "file_size": len(outer.file_bytes), "file_path": "videos/file_1.mp4"}})
                if method == "getMe":
                    return self._json({"ok": True, "result": {"id": 111, "username": "test_bot", "first_name": "Test Bot", "is_bot": True}})
                if method == "getChatMember":
                    st = outer.member_status.get((str(params["chat_id"]), params["user_id"]), outer.default_status)
                    if params["chat_id"] == "@broken":
                        return self._json({"ok": False, "error_code": 400, "description": "Bad Request: chat not found"}, 400)
                    return self._json({"ok": True, "result": {"status": st}})
                if method == "getChat":
                    return self._json({"ok": True, "result": {"id": -1001, "username": params["chat_id"].lstrip("@"), "title": "T"}})
                if method == "getChatMemberCount":
                    return self._json({"ok": True, "result": 4242})
                if method in ("sendMessage", "sendVideo", "sendPhoto"):
                    cid = params.get("chat_id")
                    if not isinstance(cid, int):
                        cid = int(cid) if cid else 0
                    outer.send_log.append((method, params))
                    beh = outer.send_behaviour.get(cid)
                    if beh:
                        body = {"ok": False, "error_code": beh[0], "description": beh[1]}
                        if beh[0] == 429:
                            body["parameters"] = {"retry_after": 0}
                            outer.send_behaviour.pop(cid)  # succeed on retry
                        return self._json(body, beh[0])
                    res = {"message_id": 1}
                    if method == "sendPhoto":
                        res["photo"] = [{"file_id": "PHOTO_FILE_ID"}]
                    return self._json({"ok": True, "result": res})
                return self._json({"ok": False, "error_code": 404, "description": "unknown"}, 404)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()


@pytest.fixture(scope="session")
def fake_tg():
    f = FakeTelegram()
    yield f
    f.close()


@pytest.fixture()
def env(tmp_path, monkeypatch, fake_tg):
    """Fresh copy of the real bot DB + settings pointing at it."""
    bot_dir = tmp_path / "bot"
    (bot_dir / "data").mkdir(parents=True)
    shutil.copytree(PROJECT / "bot" / "locales", bot_dir / "locales")
    original = Path("/home/claude/original_database.db")
    src = original if original.exists() else PROJECT / "bot" / "data" / "database.db"
    shutil.copy(src, bot_dir / "data" / "database.db")
    monkeypatch.setenv("BOT_DIR", str(bot_dir))
    monkeypatch.setenv("BOT_TOKEN", TOKEN)
    monkeypatch.setenv("ADMIN_IDS", str(SUPER_ID))
    monkeypatch.setenv("DB_PATH", "data/database.db")
    monkeypatch.setenv("TELEGRAM_API_BASE", fake_tg.url)
    monkeypatch.setenv("SECRET_KEY", "test-secret-key")
    monkeypatch.setenv("APP_TZ", "Asia/Tashkent")
    for k in ("ENFORCE_SUBSCRIPTION",):
        monkeypatch.delenv(k, raising=False)
    from app import config, deps, i18n, repo, channels
    config.get_settings.cache_clear()
    i18n.get_locales.cache_clear()
    deps._tg = None
    repo._seen_day.clear()
    channels._cache.clear()
    fake_tg.send_log.clear(); fake_tg.send_behaviour.clear(); fake_tg.member_status.clear()
    fake_tg.default_status = "member"; fake_tg.support_range = True; fake_tg.too_big_file_ids.clear(); fake_tg.delay = 0
    from app import migrate
    migrate.migrate()
    yield config.get_settings()
    config.get_settings.cache_clear()
