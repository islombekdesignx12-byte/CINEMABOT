#!/usr/bin/env python3
"""Attach a poster to an existing movie (the Mini App never uploads movies; posters are optional art).

  python scripts/set_poster.py 12 /path/poster.jpg        # copies into data/posters/12.jpg, served at /posters/12.jpg
  python scripts/set_poster.py 12 https://host/p.jpg      # stores an external https URL
  python scripts/set_poster.py 12 --remove
Only writes table movie_posters; the bot's `movies` table is not touched."""
import argparse
import shutil
import sqlite3
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app import migrate  # noqa: E402
from app.config import get_settings  # noqa: E402


def main() -> int:
    s = get_settings()
    ap = argparse.ArgumentParser()
    ap.add_argument("code", type=int)
    ap.add_argument("source", nargs="?")
    ap.add_argument("--remove", action="store_true")
    a = ap.parse_args()
    migrate.migrate()
    c = sqlite3.connect(str(s.db_path), timeout=30)
    try:
        if not c.execute("SELECT 1 FROM movies WHERE code=?", (a.code,)).fetchone():
            print("No such movie code:", a.code)
            return 1
        if a.remove:
            c.execute("DELETE FROM movie_posters WHERE movie_code=?", (a.code,))
            c.commit()
            print("Poster removed")
            return 0
        if not a.source:
            print("source required")
            return 2
        if a.source.lower().startswith("https://"):
            url = a.source
        else:
            src = Path(a.source)
            ext = src.suffix.lower()
            if not src.is_file() or ext not in {".jpg", ".jpeg", ".png", ".webp"}:
                print("Need an existing .jpg/.png/.webp file")
                return 1
            s.posters_dir.mkdir(parents=True, exist_ok=True)
            dest = s.posters_dir / f"{a.code}{ext}"
            shutil.copy2(src, dest)
            url = f"/posters/{dest.name}"
        c.execute("INSERT INTO movie_posters (movie_code,url,created_at) VALUES (?,?,?) "
                  "ON CONFLICT(movie_code) DO UPDATE SET url=excluded.url", (a.code, url, int(time.time())))
        c.commit()
        print("Poster set:", url)
        return 0
    finally:
        c.close()


if __name__ == "__main__":
    raise SystemExit(main())
