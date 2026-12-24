# INSTALL (Ubuntu 22.04+ VPS, domain with an A-record pointing at the server)

## 0. Before anything
1. **Rotate the bot token** in @BotFather (`/revoke`): the original archive contained a real token. Put the new one in `bot/.env` on the server only.
2. Keep your live `bot/data/database.db`. Do not overwrite it with the one inside this ZIP.

## 1. Copy & deploy
    scp islombek-studios.zip root@SERVER:/root/ && ssh root@SERVER
    apt install -y unzip && unzip islombek-studios.zip -d /root/src && cd /root/src/ISLOMBEK-STUDIOS
    cp bot/.env.example bot/.env && nano bot/.env       # BOT_TOKEN, ADMIN_IDS (existing live bot: keep its own .env)
    sudo bash deployment/deploy.sh example.uz

`deploy.sh` installs packages, creates user `islombek`, venv, builds both frontends, writes nginx + systemd + logrotate, obtains the Let's Encrypt certificate, starts `islombek-api` and the daily backup timer. It creates `backend/.env` from `.env.example` with a random `SECRET_KEY` if absent.

## 2. Connect Telegram
    sudo -u islombek /opt/islombek-studios/.venv/bin/python /opt/islombek-studios/scripts/setup_bot.py --url https://example.uz
Default menu button → Mini App; each admin's chat → Admin Panel (`/admin/`). (Admins must have pressed /start once.) Alternative: BotFather → /newapp or Menu Button with the same URLs.

## 3. Bot
If the bot already runs elsewhere (screen/pm2/systemd), leave it; just make sure it uses the same `data/database.db` and has the WAL patch from `bot/db/database.py`. To run it under systemd: stop the old process, then `systemctl restart islombek-bot`. **Two bot instances polling at once will conflict.**

## 4. Check
    curl https://example.uz/api/health        # {"status":"ok",...}
    systemctl status islombek-api islombek-backup.timer
    journalctl -u islombek-api -n 50
Open the bot → menu button. Admins: Admin Panel button.

## Update
Upload the new ZIP, unzip, re-run `deploy.sh` (idempotent, keeps `.env` and `data/`).

## Optional
- Posters: `python scripts/set_poster.py <code> poster.jpg`
- Big videos in-app: self-hosted Bot API server + `TELEGRAM_API_BASE=http://127.0.0.1:8081`
- Local dev: `cd backend && APP_ENV=dev uvicorn app.main:app --reload`; `cd miniapp && npm i && npm run dev` (same for `admin`). Outside Telegram the apps show the “open in Telegram” screen by design.
