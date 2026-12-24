"""Online SQLite backup + retention.  python -m app.backup [--keep N] [--label NAME]
Safe while the bot and API are running (uses SQLite's backup API; WAL-aware)."""
from __future__ import annotations

import argparse
import sqlite3
import sys
from pathlib import Path

from .config import get_settings
from .migrate import backup_database


def prune(backup_dir: Path, keep: int, prefix: str = "daily") -> list[Path]:
    files = sorted(backup_dir.glob(f"{prefix}-*.db"), key=lambda p: p.stat().st_mtime, reverse=True)
    removed = []
    for f in files[max(keep, 1):]:
        f.unlink(missing_ok=True)
        removed.append(f)
    return removed


def verify(path: Path) -> bool:
    c = sqlite3.connect(str(path))
    try:
        return c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    finally:
        c.close()


def main(argv: list[str] | None = None) -> int:
    s = get_settings()
    ap = argparse.ArgumentParser()
    ap.add_argument("--keep", type=int, default=s.backup_keep)
    ap.add_argument("--label", default="daily")
    a = ap.parse_args(argv)
    dest = backup_database(s.db_path, s.backup_dir, a.label)
    if not verify(dest):
        dest.unlink(missing_ok=True)
        print("BACKUP FAILED: integrity_check", file=sys.stderr)
        return 1
    removed = prune(s.backup_dir, a.keep, a.label)
    print(f"ok {dest} ({dest.stat().st_size} bytes); pruned {len(removed)} old")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
