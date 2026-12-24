# TESTING — what was verified and what was not

## Run
    cd backend && pip install -r requirements.txt pytest && python -m pytest -q
Tests copy the real bot database to a temp dir and never touch the original.

## Verified here (offline sandbox)
- **51 backend tests pass**: initData HMAC (valid/tampered/expired/wrong bot), stream tokens, rate limits, log scrubbing, `.ftl` parsing, migration (backup, idempotency, bot-compat, refuses foreign/missing DB), repository queries on the real data (search incl. Unicode, filters, favorites shared with `likes`), Range parsing/streaming, route-level auth (401/403/blocked/subscription/limited-vs-super admin), broadcast state machine.
- **Mini App + Admin Panel rendered in real Chromium** (390×844 phone, 1280×800 desktop) against the real backend handlers and real database with a fake Telegram: home, catalog, filters, search, details, favorites, language switch (uz/ru/en), intro, a real `<video>` playing and seeking via Range, subscription gate; admin dashboard, users, requests (limited admin read-only), channels, trends, settings, broadcast compose → draft → test → two-step confirm, 403 and no-initData screens.

## NOT verified (be aware)
- No real Telegram: no real initData from a client, no real `getFile`/video download, no real channel membership, no real broadcast delivery. These paths are tested only against a fake Telegram.
- `fastapi`, `aiogram`, `vite`, `framer-motion` were not installable offline. Routes were tested through a small FastAPI stub calling the real handlers; the frontends were bundled with esbuild and a framer-motion stub (animations were not rendered). **First real `npm run build` / `uvicorn` start on the server is the true integration test.** `npm run typecheck` (tsc) was never run — fix any type nits it reports.
- No load test; nginx/systemd/certbot files were written but not executed.
- Videos larger than 20 MB cannot be fetched through the cloud Bot API (`getFile` limit); the player falls back to “Telegram orqali ko'rish” (bot sends the video). A self-hosted Bot API server (`TELEGRAM_API_BASE`) removes this limit.
