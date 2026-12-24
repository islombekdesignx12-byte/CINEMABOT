# API (FastAPI) — ISLOMBEK STUDIOS

Base: same origin, `/api`. Auth on every route except `/api/health` and `/api/movies/{code}/stream`:

    Authorization: tma <Telegram.WebApp.initData>

The server verifies the HMAC signature, `auth_date` freshness (default 24 h) and the user's block status on **every** request.
Errors always look like `{"error": {"code": "...", "message": "...", ...}}`.
Codes: `unauthorized`, `invalid_signature`, `init_data_expired`, `blocked`(403), `subscription_required`(403, has `channels:[{chat_id,title,url}]`), `forbidden`(403), `not_found`(404), `rate_limited`(429), `validation_error`(422), `too_big`(413), `bot_blocked`(409), `upstream_error`(502).

Movie object (never contains `file_id`):
`{code,title,genre,country,year,rating,description,created_at,is_trending,likes_count,is_favorite,poster_url|null}`
`genre`/`country` are the bot's keys (e.g. `action`, `usa`); labels come from `/api/genres`, `/api/countries`.
Page object: `{items,total,page,page_size,has_more}`.

## Mini App
| Method & path | Notes |
|---|---|
| `GET /api/health` | no auth. `{status,db,time}` |
| `GET /api/me` | `{user_id,first_name,last_name,full_name,username,photo_url,language,is_admin,role('super'\|'limited'\|null),member_since,stats:{favorites,requests},subscription:{ok,missing[]}}` |
| `POST /api/me/language` | body `{language:'uz'\|'ru'\|'en'}` — writes `users.language` (shared with the bot) |
| `POST /api/subscription/check` | forces a fresh mandatory-channel check → `{ok,missing[]}` |
| `GET /api/home` | `{featured[],trending[],latest[],popular[],genres:[{key,labels,count}]}` |
| `GET /api/movies` | `page,page_size(≤50),genre,country,year,sort(new\|rating\|year\|popular\|title),trending` |
| `GET /api/trending` | page |
| `GET /api/search?q=` | title / code / genre / country / year, Unicode-aware, ranked |
| `GET /api/movies/{code}` | one movie |
| `GET /api/genres`, `GET /api/countries` | `{items:[{key,labels:{uz,ru,en},count}]}`; countries also `years[]` |
| `GET /api/favorites` | page — the bot's `likes` table |
| `POST /api/favorites/{code}` / `DELETE …` | `{is_favorite,likes_count}` |
| `GET /api/movies/{code}/stream-info` | `{streamable:true,url,expires_in,size,mime}` or `{streamable:false,reason:'too_big'\|'unavailable'}` |
| `GET /api/movies/{code}/stream?t=<token>` | video bytes, HTTP Range (206). Token is short-lived, bound to user+movie. Use as `<video src>`. |
| `POST /api/movies/{code}/telegram` | bot sends the movie card (video+caption+like button) to the user's chat. (POST, not GET: it has a side effect.) |

## Admin (`role` required; `super` = ADMIN_IDS, `limited` = `admins` table)
| Method & path | Role |
|---|---|
| `GET /api/admin/dashboard` | super — totals, `series.{new_users,likes,movies,active_users}` (14 days, `[{day,value}]`), `trending[]`, `top_liked[]`, `genres[]` |
| `GET /api/admin/users?q&status(all\|active\|blocked)&page&page_size` | super |
| `POST /api/admin/users/{id}/block` · `/unblock` | super (super admins/self protected) |
| `GET /api/admin/requests?status(new\|in_progress\|done\|rejected)&page` | any admin (read) — includes `counts` |
| `GET /api/admin/requests/{id}` | any admin |
| `POST /api/admin/requests/{id}/status` `{status}` | super |
| `GET /api/admin/channels` | super — live status: `status('ok'\|'bot_not_admin'\|'error'),members,bot_is_admin,error` |
| `GET /api/admin/trends` | any admin — `{items[],pending_requests[],stats}` (read-only) |
| `GET /api/admin/settings` | super — server, database, languages, backups, security, bot |
| `POST /api/admin/broadcast` | super — multipart: `text`, `parse_html`, `buttons` (JSON `[{text,url}]`, ≤3), `photo` (JPEG/PNG ≤5 MB) → draft |
| `GET /api/admin/broadcast` · `/{id}` | super — `{id,status(draft\|running\|done\|cancelled\|failed\|interrupted),total,sent,failed,blocked,processed,progress}` |
| `POST /api/admin/broadcast/{id}/test` | sends a preview to the admin only |
| `POST /api/admin/broadcast/{id}/confirm` | atomic draft→running (cannot be sent twice) |
| `POST /api/admin/broadcast/{id}/cancel` | |

There is intentionally **no** endpoint that adds/uploads movies.
