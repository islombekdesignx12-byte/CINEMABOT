# DATABASE — one shared SQLite file

Mini App, Admin Panel, API and the Telegram bot all use **the bot's existing file**: `bot/data/database.db` (`DB_PATH`, resolved relative to `bot/`). No second database is ever created: if the file is missing, the API refuses to start.

## Existing tables (owned by the bot — never altered except as listed)
| Table | Columns |
|---|---|
| `users` | user_id PK, username, full_name, language ('uz'), is_blocked, created_at |
| `movies` | code PK, title, genre, country, year, rating, description, **file_id**, created_at, created_by, is_trending |
| `genres`, `countries` | key PK |
| `likes` | (user_id, movie_code) PK, created_at — **the Mini App "Favorites"** |
| `requests` | id, user_id, movie_name, created_at |
| `channels` | id, chat_id UNIQUE, title, is_mandatory, created_at |
| `admins` | user_id PK, role ('limited') |
| `settings` | key PK, value |
| `trend_requests`, `broadcast_requests` | bot's own workflow tables |

`file_id` is read only by the server to stream the video; it is never returned by any API response.

## What the migration adds (`backend/app/migrate.py`, schema version 1)
Only **additions**, all with defaults, so the bot is unaffected:
- `requests.status TEXT NOT NULL DEFAULT 'new'`, `requests.updated_at INTEGER`, `requests.handled_by INTEGER`
- tables `movie_posters(movie_code PK, url, created_at)`, `miniapp_activity(user_id, day, first_seen)`, `miniapp_broadcasts(...)`, `miniapp_audit(...)`
- indices on movies(created_at, genre, country, year, is_trending), likes(movie_code), users(created_at), requests(user_id, status)
- `settings.miniapp_schema_version = 1`
- `PRAGMA journal_mode=WAL` (persistent; the bot also enables WAL + `busy_timeout` in `bot/db/database.py` — the only bot file changed, 3 PRAGMAs, so bot and API can write concurrently).

Safety: backup first (`backups/pre-miniapp-migration-*.db`, SQLite online-backup API), single `BEGIN IMMEDIATE` transaction (all-or-nothing), idempotent (re-running changes nothing), refuses a database that is not the bot's.

## Concurrency
Short-lived connections, `busy_timeout`, writes in `BEGIN IMMEDIATE`; the API is a single process (single uvicorn worker). Admin rights are never stored by the Mini App: `ADMIN_IDS` (super) + `admins` table (limited) are re-read on every request.

## Backups
`python -m app.backup` (daily via `islombek-backup.timer`, keeps `BACKUP_KEEP`=14, runs `integrity_check`). Files: `bot/data/backups/`.

## Rollback
Stop `islombek-api` and the bot, then either
1. **Full restore** (loses data written after the backup):  
   `python scripts/rollback_migration.py --restore bot/data/backups/pre-miniapp-migration-XXXX.db --yes`
2. **Drop only the additions** (keeps all data):  
   `python scripts/rollback_migration.py --drop-new --yes` (needs SQLite ≥ 3.35 for column drop).

Both first write a `pre-rollback-*.db` safety copy. The bot works with or without the additions.

## Important
`bot/data/database.db` in this archive is the **real data you uploaded**. On a server that already has a live database, do **not** overwrite it: `deploy.sh` excludes `data/` from the sync.
