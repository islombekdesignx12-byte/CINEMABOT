#!/usr/bin/env python3
"""Roll back the Mini App migration.

  python scripts/rollback_migration.py --list
  python scripts/rollback_migration.py --restore backups/pre-miniapp-migration-XXXX.db --yes   # full restore (recommended)
  python scripts/rollback_migration.py --drop-new --yes                                         # remove only what the migration added

STOP the bot and the API first (systemctl stop islombek-bot islombek-api).
Both modes first make a safety copy of the current database. A full restore LOSES everything
written after that backup (new users, likes...). --drop-new keeps all data."""
import argparse
import shutil
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app.config import get_settings  # noqa: E402
from app.migrate import NEW_INDEX_NAMES, NEW_TABLE_NAMES, REQUEST_COLUMNS, VERSION_KEY, backup_database  # noqa: E402


def main() -> int:
    s = get_settings()
    ap = argparse.ArgumentParser()
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--restore", metavar="FILE")
    ap.add_argument("--drop-new", action="store_true")
    ap.add_argument("--yes", action="store_true")
    a = ap.parse_args()

    if a.list:
        for f in sorted(s.backup_dir.glob("*.db")):
            print(f"{f}  {f.stat().st_size} bytes")
        return 0
    if not (a.restore or a.drop_new):
        ap.print_help()
        return 2
    if not a.yes:
        print("Refusing without --yes. Stop the bot and API first.")
        return 2

    safety = backup_database(s.db_path, s.backup_dir, "pre-rollback")
    print("Safety copy:", safety)

    if a.restore:
        src = Path(a.restore)
        if not src.is_file():
            print("Backup file not found:", src)
            return 1
        c = sqlite3.connect(str(src))
        ok = c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        c.close()
        if not ok:
            print("Backup failed integrity_check; aborting.")
            return 1
        for suf in ("-wal", "-shm"):
            Path(str(s.db_path) + suf).unlink(missing_ok=True)
        shutil.copy2(src, s.db_path)
        print("Restored", src, "->", s.db_path)
        return 0

    c = sqlite3.connect(str(s.db_path), isolation_level=None)
    try:
        c.execute("BEGIN IMMEDIATE")
        for i in NEW_INDEX_NAMES:
            c.execute(f"DROP INDEX IF EXISTS {i}")
        for t in NEW_TABLE_NAMES:
            c.execute(f"DROP TABLE IF EXISTS {t}")
        cols = {r[1] for r in c.execute("PRAGMA table_info(requests)")}
        for col in REQUEST_COLUMNS:
            if col in cols:
                c.execute(f"ALTER TABLE requests DROP COLUMN {col}")  # needs SQLite >= 3.35
        c.execute("DELETE FROM settings WHERE key=?", (VERSION_KEY,))
        c.execute("COMMIT")
    except sqlite3.Error as e:
        c.execute("ROLLBACK")
        print("Failed, nothing changed:", e)
        return 1
    finally:
        c.close()
    print("Mini App tables/columns removed. Bot data untouched.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
