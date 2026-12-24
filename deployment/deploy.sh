#!/usr/bin/env bash
# Install / update on Ubuntu 22.04+ as root:  sudo bash deployment/deploy.sh example.uz
# Idempotent. Never overwrites .env files, never touches data/database.db except through the safe migration (backup first).
set -euo pipefail
DOMAIN="${1:?usage: deploy.sh <domain>}"
APP=/opt/islombek-studios
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

apt-get update -y
apt-get install -y python3 python3-venv nginx certbot python3-certbot-nginx sqlite3 rsync curl
command -v node >/dev/null || { curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && apt-get install -y nodejs; }

id islombek &>/dev/null || useradd --system --create-home --shell /usr/sbin/nologin islombek
mkdir -p "$APP"
# Code only; keep the live database, .env files and logs exactly as they are.
rsync -a --delete --exclude '.env' --exclude 'data/' --exclude 'logs/' --exclude 'node_modules' --exclude 'dist' --exclude '.venv' --exclude '__pycache__' "$SRC"/ "$APP"/
mkdir -p "$APP/bot/data" "$APP/bot/logs"

[ -d "$APP/.venv" ] || python3 -m venv "$APP/.venv"
"$APP/.venv/bin/pip" install -q --upgrade pip
"$APP/.venv/bin/pip" install -q -r "$APP/bot/requirements.txt" -r "$APP/backend/requirements.txt"

for f in "$APP/bot/.env" "$APP/backend/.env"; do
  if [ ! -f "$f" ]; then echo "!! $f missing — create it (see .env.example) and re-run"; fi
done
[ -f "$APP/bot/.env" ] || exit 1
[ -f "$APP/backend/.env" ] || { cp "$APP/.env.example" "$APP/backend/.env"; sed -i "s|^SECRET_KEY=.*|SECRET_KEY=$(openssl rand -hex 32)|; s|example.uz|$DOMAIN|" "$APP/backend/.env"; echo "Created backend/.env — review it."; }
chmod 600 "$APP/bot/.env" "$APP/backend/.env"

# Frontends
( cd "$APP/miniapp" && npm install --no-audit --no-fund && npm run build )
( cd "$APP/admin"   && npm install --no-audit --no-fund && npm run build )

chown -R islombek:islombek "$APP"
sed "s/example.uz/$DOMAIN/g" "$APP/deployment/nginx/islombek.conf" > /etc/nginx/sites-available/islombek.conf
ln -sf /etc/nginx/sites-available/islombek.conf /etc/nginx/sites-enabled/islombek.conf
cp "$APP"/deployment/systemd/*.service "$APP"/deployment/systemd/*.timer /etc/systemd/system/
cp "$APP/deployment/logrotate/islombek" /etc/logrotate.d/islombek
systemctl daemon-reload

# Certificate first (nginx config needs it); then reload.
if [ ! -d "/etc/letsencrypt/live/$DOMAIN" ]; then
  rm -f /etc/nginx/sites-enabled/islombek.conf
  certbot certonly --nginx -d "$DOMAIN" --agree-tos -m "admin@$DOMAIN" --non-interactive || { echo "certbot failed: check DNS A-record for $DOMAIN"; exit 1; }
  ln -sf /etc/nginx/sites-available/islombek.conf /etc/nginx/sites-enabled/islombek.conf
fi
nginx -t && systemctl reload nginx

# Migration runs automatically on API start (backup first). Take an explicit one too.
sudo -u islombek "$APP/.venv/bin/python" -m app.backup --label pre-deploy 2>/dev/null || true
systemctl enable --now islombek-api islombek-backup.timer
systemctl restart islombek-api
systemctl enable islombek-bot >/dev/null
echo "Bot service installed but NOT restarted (it is your running bot). Run: systemctl restart islombek-bot  — only if you moved it to systemd."
sleep 2; curl -fsS http://127.0.0.1:8000/api/health && echo
echo "Next: sudo -u islombek $APP/.venv/bin/python $APP/scripts/setup_bot.py --url https://$DOMAIN"
