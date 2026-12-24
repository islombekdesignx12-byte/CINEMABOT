"""Telegram initData verification, signed stream tokens, rate limiting, log scrubbing."""
from __future__ import annotations

import hashlib
import hmac
import json
import logging
import re
import threading
import time
from collections import deque
from urllib.parse import parse_qsl


class AuthError(Exception):
    def __init__(self, code: str, message: str = "Unauthorized"):
        super().__init__(message)
        self.code = code
        self.message = message


# ------------------------------------------------------------------ initData
def verify_init_data(init_data: str, bot_token: str, max_age: int, now: float | None = None) -> dict:
    """Validate `Telegram.WebApp.initData` exactly as documented by Telegram.

    secret_key = HMAC_SHA256(key="WebAppData", msg=bot_token)
    hash       = HMAC_SHA256(key=secret_key, msg=data_check_string)
    data_check_string = all received fields except `hash`, sorted by key, "k=v" joined by "\\n".
    """
    if not init_data or len(init_data) > 8192:
        raise AuthError("invalid_init_data", "initData missing or too large")
    try:
        pairs = parse_qsl(init_data, keep_blank_values=True, strict_parsing=True)
    except ValueError:
        raise AuthError("invalid_init_data", "malformed initData")
    fields = dict(pairs)
    if len(fields) != len(pairs):
        raise AuthError("invalid_init_data", "duplicate fields")
    received_hash = fields.pop("hash", None)
    if not received_hash:
        raise AuthError("invalid_init_data", "hash missing")

    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(fields.items()))
    secret = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
    expected = hmac.new(secret, data_check_string.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, received_hash.lower()):
        raise AuthError("invalid_signature", "initData signature mismatch")

    try:
        auth_date = int(fields.get("auth_date", ""))
    except ValueError:
        raise AuthError("invalid_init_data", "auth_date missing")
    t = time.time() if now is None else now
    if auth_date > t + 60:
        raise AuthError("invalid_init_data", "auth_date in the future")
    if t - auth_date > max_age:
        raise AuthError("init_data_expired", "initData expired, reopen the app")

    try:
        user = json.loads(fields.get("user", ""))
        user_id = int(user["id"])
    except (ValueError, KeyError, TypeError):
        raise AuthError("invalid_init_data", "user missing")
    if user_id <= 0 or user.get("is_bot"):
        raise AuthError("invalid_init_data", "bad user")
    user["id"] = user_id
    return {"user": user, "auth_date": auth_date, "query_id": fields.get("query_id")}


# -------------------------------------------------------------- stream tokens
def _sig(secret: bytes, payload: str) -> str:
    return hmac.new(secret, payload.encode(), hashlib.sha256).hexdigest()[:40]


def make_stream_token(secret: bytes, user_id: int, code: int, ttl: int, now: float | None = None) -> str:
    exp = int((time.time() if now is None else now) + ttl)
    payload = f"{user_id}.{code}.{exp}"
    return f"{payload}.{_sig(secret, 'stream:' + payload)}"


def verify_stream_token(secret: bytes, token: str, code: int, now: float | None = None) -> int:
    """Returns the user id the token was issued to, or raises AuthError."""
    parts = (token or "").split(".")
    if len(parts) != 4 or len(token) > 120:
        raise AuthError("invalid_token", "bad stream token")
    uid_s, code_s, exp_s, sig = parts
    payload = f"{uid_s}.{code_s}.{exp_s}"
    if not hmac.compare_digest(_sig(secret, "stream:" + payload), sig):
        raise AuthError("invalid_token", "bad stream token")
    try:
        uid, tcode, exp = int(uid_s), int(code_s), int(exp_s)
    except ValueError:
        raise AuthError("invalid_token", "bad stream token")
    if tcode != code:
        raise AuthError("invalid_token", "token is for another movie")
    if (time.time() if now is None else now) > exp:
        raise AuthError("token_expired", "stream link expired")
    return uid


# --------------------------------------------------------------- rate limiter
class RateLimiter:
    """Sliding-window limiter, in memory (single backend process)."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()
        self._last_gc = time.monotonic()

    def allow(self, key: str, limit: int, window: float = 60.0) -> bool:
        now = time.monotonic()
        with self._lock:
            q = self._hits.setdefault(key, deque())
            while q and now - q[0] > window:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            if now - self._last_gc > 120:  # drop idle keys
                self._last_gc = now
                for k in [k for k, v in self._hits.items() if not v or now - v[-1] > window]:
                    self._hits.pop(k, None)
            return True


limiter = RateLimiter()

# ---------------------------------------------------------------- log scrubbing
_TOKEN_RE = re.compile(r"bot\d{5,}:[A-Za-z0-9_-]{20,}")
_INITDATA_RE = re.compile(r"(hash=)[0-9a-f]{64}")


def scrub(text: str) -> str:
    return _INITDATA_RE.sub(r"\1<redacted>", _TOKEN_RE.sub("bot<redacted>", text))


class ScrubFilter(logging.Filter):
    """Never let the bot token or an initData hash reach a log file."""

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            record.msg = scrub(record.getMessage())
            record.args = ()
            if record.exc_info:
                record.exc_text = scrub(logging.Formatter().formatException(record.exc_info))
                record.exc_info = None
        except Exception:
            pass
        return True
