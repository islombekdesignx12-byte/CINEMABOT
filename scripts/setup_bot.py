#!/usr/bin/env python3
"""Point the bot's menu button at the Mini App (and the admins' menu button at the Admin Panel).

  python scripts/setup_bot.py --url https://example.uz            # default menu button -> Mini App, each admin chat -> /admin/
  python scripts/setup_bot.py --url https://example.uz --no-admin # only the default button
  python scripts/setup_bot.py --reset                             # back to the normal commands menu
Uses only Telegram's setChatMenuButton. The bot's own code is not modified. Token is read from .env, never printed."""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app.config import get_settings  # noqa: E402
from app.telegram import TelegramClient, TelegramError  # noqa: E402


def main() -> int:
    s = get_settings()
    ap = argparse.ArgumentParser()
    ap.add_argument("--url")
    ap.add_argument("--no-admin", action="store_true")
    ap.add_argument("--reset", action="store_true")
    ap.add_argument("--app-title", default="🎬 Kinolar")
    ap.add_argument("--admin-title", default="⚙️ Admin")
    a = ap.parse_args()
    tg = TelegramClient(s.bot_token, s.tg_api_base)
    try:
        if a.reset:
            tg.call("setChatMenuButton", menu_button={"type": "commands"})
            for i in s.admin_ids:
                tg.call("setChatMenuButton", chat_id=i, menu_button={"type": "commands"})
            print("Menu buttons reset")
            return 0
        if not a.url or not a.url.startswith("https://"):
            print("--url must be https:// (Telegram requires HTTPS for Mini Apps)")
            return 2
        base = a.url.rstrip("/")
        tg.call("setChatMenuButton", menu_button={"type": "web_app", "text": a.app_title, "web_app": {"url": base + "/"}})
        print("Default menu button ->", base + "/")
        if not a.no_admin:
            for i in s.admin_ids:
                try:
                    tg.call("setChatMenuButton", chat_id=i, menu_button={"type": "web_app", "text": a.admin_title, "web_app": {"url": base + "/admin/"}})
                    print("Admin", i, "->", base + "/admin/")
                except TelegramError as e:
                    print("Admin", i, "skipped:", e)  # e.g. admin never pressed /start
        return 0
    except TelegramError as e:
        print("Telegram error:", e)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
