"""Minimal Telegram Bot API client (sync `requests`, always called from worker threads).

The bot token only ever lives here, on the server. Errors are scrubbed so the token
(which is part of every Bot API URL) can never leak into logs or API responses.
"""
from __future__ import annotations

import json
import threading
import time
from pathlib import Path
from typing import Any

import requests

from .security import scrub


class TelegramError(Exception):
    def __init__(self, code: int, description: str, retry_after: int | None = None):
        super().__init__(f"{code}: {description}")
        self.code = code
        self.description = description
        self.retry_after = retry_after

    @property
    def too_big(self) -> bool:
        return "too big" in self.description.lower()


class TelegramClient:
    def __init__(self, token: str, api_base: str = "https://api.telegram.org"):
        self._token = token
        self._base = api_base.rstrip("/")
        self._s = requests.Session()
        self._lock = threading.Lock()
        self._cache: dict[str, tuple[float, Any]] = {}

    # -- plumbing ------------------------------------------------------
    def _url(self, method: str) -> str:
        return f"{self._base}/bot{self._token}/{method}"

    def call(self, method: str, timeout: float = 30, files: dict | None = None, **params: Any) -> Any:
        try:
            if files:
                data = {k: (json.dumps(v) if isinstance(v, (dict, list)) else v) for k, v in params.items() if v is not None}
                r = self._s.post(self._url(method), data=data, files=files, timeout=(10, 60))
            else:
                r = self._s.post(self._url(method), json={k: v for k, v in params.items() if v is not None}, timeout=(10, timeout))
        except requests.RequestException as exc:
            raise TelegramError(0, scrub(f"network error: {type(exc).__name__}")) from None
        try:
            body = r.json()
        except ValueError:
            raise TelegramError(r.status_code, "invalid response from Telegram") from None
        if not body.get("ok"):
            retry = (body.get("parameters") or {}).get("retry_after")
            raise TelegramError(int(body.get("error_code", r.status_code)), str(body.get("description", "error")), retry)
        return body["result"]

    def _cached(self, key: str, ttl: float, fn):
        now = time.monotonic()
        with self._lock:
            hit = self._cache.get(key)
            if hit and now - hit[0] < ttl:
                return hit[1]
        val = fn()
        with self._lock:
            self._cache[key] = (now, val)
            if len(self._cache) > 5000:
                self._cache = {k: v for k, v in self._cache.items() if now - v[0] < ttl}
        return val

    # -- info ----------------------------------------------------------
    def get_me(self) -> dict:
        return self._cached("me", 3600, lambda: self.call("getMe"))

    def get_file(self, file_id: str) -> dict:
        """Cached ~10 min (Telegram file links stay valid for at least 1 hour)."""
        return self._cached(f"file:{file_id}", 600, lambda: self.call("getFile", file_id=file_id))

    def file_url(self, file_path: str) -> str:
        return f"{self._base}/file/bot{self._token}/{file_path.lstrip('/')}"

    def open_file(self, file_path: str, range_header: str | None = None) -> requests.Response:
        headers = {"Range": range_header} if range_header else {}
        try:
            return self._s.get(self.file_url(file_path), headers=headers, stream=True, timeout=(10, 60))
        except requests.RequestException as exc:
            raise TelegramError(0, scrub(f"network error: {type(exc).__name__}")) from None

    def get_chat_member(self, chat_id: str, user_id: int) -> dict:
        return self.call("getChatMember", chat_id=chat_id, user_id=user_id)

    def get_chat(self, chat_id: str) -> dict:
        return self._cached(f"chat:{chat_id}", 300, lambda: self.call("getChat", chat_id=chat_id))

    def get_chat_member_count(self, chat_id: str) -> int:
        return self._cached(f"cnt:{chat_id}", 300, lambda: self.call("getChatMemberCount", chat_id=chat_id))

    # -- sending -------------------------------------------------------
    def send_video(self, chat_id: int, file_id: str, caption: str, reply_markup: dict | None = None) -> dict:
        return self.call("sendVideo", chat_id=chat_id, video=file_id, caption=caption,
                         parse_mode="HTML", reply_markup=reply_markup)

    def send_message(self, chat_id: int, text: str, html: bool = False, reply_markup: dict | None = None) -> dict:
        return self.call("sendMessage", chat_id=chat_id, text=text, parse_mode="HTML" if html else None,
                         reply_markup=reply_markup, link_preview_options={"is_disabled": True})

    def send_photo(self, chat_id: int, photo: str | Path, caption: str | None, html: bool = False,
                   reply_markup: dict | None = None) -> dict:
        """`photo` is a Telegram file_id (str) or a local file path (Path -> multipart upload)."""
        extra = dict(chat_id=chat_id, caption=caption, parse_mode="HTML" if html else None, reply_markup=reply_markup)
        if isinstance(photo, Path):
            with photo.open("rb") as fh:
                return self.call("sendPhoto", files={"photo": (photo.name, fh)}, **extra)
        return self.call("sendPhoto", photo=photo, **extra)
