# ISLOMBEK STUDIOS

Telegram Mini App (kino katalogi + video pleyer) + alohida Admin Panel + FastAPI backend — mavjud kino-botning **o'sha SQLite bazasi** ustida.

```
bot/        mavjud aiogram bot (faqat connect() ga WAL PRAGMA qo'shilgan)
backend/    FastAPI: initData tekshiruvi, API, Range-stream, migratsiya, broadcast, testlar
miniapp/    React + Vite + TS + Tailwind + Framer Motion (/)
admin/      React admin panel (/admin/, hash-router)
scripts/    setup_bot, set_poster, rollback_migration
deployment/ nginx, systemd, logrotate, deploy.sh, backup
docs/       API.md, DATABASE.md, TESTING.md ; INSTALL.md
shared/     logo.svg
```

## Asosiy qoidalar (kodda bajarilgan)
- Mini App/Admin **kino qo'shmaydi va yuklamaydi** — kinolar faqat botdan.
- Video: `file_id` va bot tokeni brauzerga **hech qachon** chiqmaydi. Server qisqa muddatli HMAC token bilan Telegram faylini Range qo'llab proksi qiladi; bo'lmasa «Telegram orqali ko'rish» (bot videoni yuboradi).
- Har so'rovda initData imzosi (HMAC), `auth_date`, bloklanganlik va majburiy obuna **serverda** tekshiriladi.
- Admin huquqi: `ADMIN_IDS` (bosh admin) + `admins` jadvali (cheklangan: faqat So'rovlar va Trendlarni ko'radi) — har so'rovda serverda.
- 3 til (uz/ru/en); til `users.language` orqali bot bilan umumiy.
- Migratsiya: avval backup, faqat qo'shish, idempotent, rollback skripti ([DATABASE.md](docs/DATABASE.md)).

Dizayn: #050505 / #101114 / #C0C0C0 / #00B7FF / #929292.

## Hujjatlar
[INSTALL.md](INSTALL.md) · [API](docs/API.md) · [DATABASE](docs/DATABASE.md) · [TESTING — nima tekshirilgan, nima yo'q](docs/TESTING.md)

## Halol cheklovlar
Haqiqiy Telegram bilan sinab ko'rilmagan; frontendlar `vite`siz esbuild bilan, backend `fastapi`siz stub bilan tekshirilgan — serverdagi birinchi `npm run build` va `uvicorn` ishga tushirish haqiqiy integratsiya sinovi. 20 MB dan katta videolar bulut Bot API orqali ilovada o'ynamaydi (fallback ishlaydi). Batafsil: TESTING.md.
