"""Calls the real route handler functions + auth dependencies against the shared DB and a fake Telegram.
(With real FastAPI installed they are the same functions the router mounts; routing/serialization is FastAPI's job.)"""
import asyncio
import json
import sqlite3
import time

import pytest

from conftest import LIMITED_ID, SUPER_ID, make_init_data
from fastapi import Request

SUPER, LIM, USER = SUPER_ID, LIMITED_ID, 777000111


def run(coro):
    return asyncio.run(coro)


def req(uid=None, init=None, **headers):
    h = dict(headers)
    if uid is not None or init:
        h["authorization"] = "tma " + (init or make_init_data(uid))
    return Request(headers=h)


def err(coro):
    from app.deps import ApiError
    with pytest.raises(ApiError) as e:
        run(coro)
    return e.value


def raw(env):
    c = sqlite3.connect(env.db_path, timeout=10); c.row_factory = sqlite3.Row
    return c


# ----------------------------------------------------------------------------- auth
def test_auth_valid_creates_user_and_roles(env):
    from app import deps
    a = run(deps.current_user(req(USER)))
    assert a.user_id == USER and a.role is None and a.db_user["language"] == "uz"
    assert run(deps.current_user(req(SUPER))).role == "super"
    assert run(deps.current_user(req(LIM))).role == "limited"


def test_auth_rejections(env):
    from app import deps
    assert err(deps.current_user(req())).status_code == 401
    assert err(deps.current_user(Request(headers={"authorization": "Bearer abc"}))).status_code == 401
    forged = make_init_data(USER).replace("hash=", "hash=00")
    assert err(deps.current_user(req(init=forged))).detail["code"] in ("invalid_signature", "invalid_init_data")
    assert err(deps.current_user(req(init=make_init_data(USER, auth_date=int(time.time()) - 10**6)))).detail["code"] == "init_data_expired"
    # fake user id inside a signed payload for another id is impossible: signature covers `user`
    c = raw(env); c.execute("update users set is_blocked=1 where user_id=?", (SUPER,)); c.commit(); c.close()
    assert err(deps.current_user(req(SUPER))).detail["code"] == "blocked"      # bot's is_blocked is honoured


def test_admin_dependencies_enforced_server_side(env):
    from app import deps
    plain = run(deps.current_user(req(USER))); lim = run(deps.current_user(req(LIM))); sup = run(deps.current_user(req(SUPER)))
    assert err(deps.admin(plain)).status_code == 403
    assert run(deps.admin(lim)) is lim and err(deps.super_admin(lim)).status_code == 403
    assert run(deps.super_admin(sup)) is sup


def test_subscription_gate_mirrors_bot(env, fake_tg):
    from app import deps
    plain = run(deps.current_user(req(USER)))
    assert run(deps.member(plain)) is plain                              # member of @uzbmediakino (fake default)
    fake_tg.member_status[("@uzbmediakino", USER)] = "left"
    from app import channels; channels._cache.clear()
    e = err(deps.member(plain))
    assert e.status_code == 403 and e.detail["code"] == "subscription_required"
    assert e.detail["channels"][0]["chat_id"] == "@uzbmediakino" and e.detail["channels"][0]["url"] == "https://t.me/uzbmediakino"
    sup = run(deps.current_user(req(SUPER)))
    assert run(deps.member(sup)) is sup                                  # admins are not gated here
    # fail-closed on Telegram errors, like bot/services/subscription.py
    fake_tg.member_status.clear(); channels._cache.clear()
    c = raw(env); c.execute("insert into channels (chat_id,title,is_mandatory,created_at) values ('@broken','B',1,1)"); c.commit(); c.close()
    assert [x["chat_id"] for x in run(channels.unsubscribed(deps.get_tg(), USER, fresh=True))] == ["@broken"]


# ---------------------------------------------------------------------------- public
def test_me_movies_search_favorites_flow(env):
    from app import deps
    from app.routers import public as P
    a = run(deps.current_user(req(SUPER)))
    me = run(P.me(a))
    assert me["is_admin"] and me["role"] == "super" and me["subscription"]["ok"] and "file_id" not in json.dumps(me)
    assert me["stats"]["favorites"] == raw(env).execute("select count(*) from likes where user_id=?", (SUPER,)).fetchone()[0]
    assert run(P.set_language(P.LanguageIn(language="ru"), a)) == {"language": "ru"}
    assert raw(env).execute("select language from users where user_id=?", (SUPER,)).fetchone()[0] == "ru"

    page = run(P.movies(a, page=1, page_size=20, genre=None, country=None, year=None, sort="rating", trending=False))
    assert page["total"] >= 8
    m = run(P.movie(1, a)); assert m["title"] == "jang"
    assert err(P.movie(424242, a)).status_code == 404
    s = run(P.search(a, q="uyda", page=1, page_size=20)); assert {x["code"] for x in s["items"]} == {2, 3}

    r = run(P.add_favorite(4, a)); assert r["is_favorite"] and r["likes_count"] >= 1
    assert 4 in {x["code"] for x in run(P.favorites(a, page=1, page_size=50))["items"]}
    assert run(P.remove_favorite(4, a))["is_favorite"] is False
    assert err(P.add_favorite(99999, a)).status_code == 404
    assert run(P.genres(a))["items"] and run(P.countries(a))["years"]
    assert run(P.home(a))["latest"]
    assert run(P.health())["db"] is True


def test_video_stream_full_flow_with_range(env, fake_tg):
    from app import deps
    from app.routers import public as P
    a = run(deps.current_user(req(USER)))
    info = run(P.stream_info(1, a))
    assert info["streamable"] and info["url"].startswith("/api/movies/1/stream?t=") and info["size"] == len(fake_tg.file_bytes)
    token = info["url"].split("t=")[1]
    assert "TEST_TOKEN" not in json.dumps(info)                                   # bot token never in responses

    async def fetch(range_hdr=None, t=token, code=1):
        resp = await P.stream(code, Request(headers={"range": range_hdr} if range_hdr else {}), t)
        body = b"".join(resp.body) if hasattr(resp, "body") else b""
        return resp, body

    resp, body = run(fetch("bytes=100-199"))
    assert resp.status_code == 206 and body == fake_tg.file_bytes[100:200] and resp.headers["Content-Range"].endswith(f"/{len(fake_tg.file_bytes)}")
    resp, body = run(fetch())
    assert resp.status_code == 200 and body == fake_tg.file_bytes
    assert run(fetch("bytes=99999999-"))[0].status_code == 416
    # authorisation: bad / foreign / expired tokens are refused
    assert err(P.stream(1, Request(headers={}), "garbage")).status_code == 401
    assert err(P.stream(2, Request(headers={}), token)).status_code == 401          # token is bound to movie 1
    c = raw(env); c.execute("update users set is_blocked=1 where user_id=?", (USER,)); c.commit(); c.close()
    assert err(P.stream(1, Request(headers={}), token)).status_code == 403          # blocked after issuing -> refused
    assert err(P.stream(424242, Request(headers={}), token)).status_code in (401, 403)


def test_video_too_big_falls_back_to_telegram_button(env, fake_tg):
    from app import deps
    from app.routers import public as P
    c = raw(env); fid = c.execute("select file_id from movies where code=1").fetchone()[0]; c.close()
    fake_tg.too_big_file_ids.add(fid)
    a = run(deps.current_user(req(USER)))
    assert run(P.stream_info(1, a)) == {"streamable": False, "reason": "too_big"}


def test_send_to_telegram(env, fake_tg):
    from app import deps
    from app.routers import public as P
    a = run(deps.current_user(req(USER)))
    assert run(P.send_to_telegram(1, a)) == {"sent": True}
    method, p = fake_tg.send_log[-1]
    assert method == "sendVideo" and p["chat_id"] == USER and p["video"].startswith("BAAC") and p["parse_mode"] == "HTML"
    assert "🎬 <b>jang</b>" in p["caption"]
    assert p["reply_markup"]["inline_keyboard"][0][0]["callback_data"] == "like:1"   # the bot's own LikeCallback format
    fake_tg.send_behaviour[USER] = (403, "Forbidden: bot was blocked by the user")
    assert err(P.send_to_telegram(1, a)).detail["code"] == "bot_blocked"
    assert err(P.send_to_telegram(424242, a)).status_code == 404


# ------------------------------------------------------------------------------ admin
def test_admin_endpoints(env, fake_tg):
    from app import deps
    from app.routers import admin as A
    sup = run(deps.current_user(req(SUPER))); lim = run(deps.current_user(req(LIM)))
    c = raw(env)
    d = run(A.dashboard(sup))
    assert d["users_total"] == c.execute("select count(*) from users").fetchone()[0]
    assert d["movies_total"] == c.execute("select count(*) from movies").fetchone()[0]
    assert d["likes_total"] == c.execute("select count(*) from likes").fetchone()[0]
    assert d["requests_total"] == c.execute("select count(*) from requests").fetchone()[0]
    assert d["trending_count"] == len(d["trending"]) == c.execute("select count(*) from movies where is_trending=1").fetchone()[0]
    assert len(d["series"]["new_users"]) == 14 and sum(x["value"] for x in d["series"]["active_users"]) >= 1
    assert d["active_today"] >= 1

    us = run(A.users(q=None, status="all", page=1, page_size=25, auth=sup)); assert us["total"] == d["users_total"]
    assert run(A.users(q="5041903465", status="all", page=1, page_size=25, auth=sup))["total"] == 1

    # block / unblock via the bot's own column
    target = c.execute("select user_id from users where user_id not in (?,?) limit 1", (SUPER, LIM)).fetchone()[0]
    assert run(A.block(target, sup))["is_blocked"] is True
    assert c.execute("select is_blocked from users where user_id=?", (target,)).fetchone()[0] == 1
    assert run(A.users(q=None, status="blocked", page=1, page_size=25, auth=sup))["total"] >= 1
    assert run(A.unblock(target, sup))["is_blocked"] is False
    assert err(A.block(SUPER, sup)).detail["code"] == "protected"
    assert err(A.block(987654321, sup)).status_code == 404

    # requests (new `status` column; the bot's rows default to 'new')
    rq = run(A.requests_list(status=None, page=1, page_size=25, auth=sup)); assert rq["total"] == 3 and rq["counts"]["new"] == 3
    rid = rq["items"][0]["id"]
    assert run(A.request_status(rid, A.StatusIn(status="done"), sup))["status"] == "done"
    assert run(A.requests_list(status="done", page=1, page_size=25, auth=lim))["total"] == 1     # limited admin may read
    assert err(A.request_status(rid, A.StatusIn(status="weird"), sup)).status_code == 422
    assert err(A.request_status(99999, A.StatusIn(status="done"), sup)).status_code == 404

    # channels: live probe through (fake) Telegram
    ch = run(A.channels_list(sup))["items"]; assert ch[0]["chat_id"] == "@uzbmediakino" and ch[0]["members"] == 4242 and ch[0]["status"] in ("ok", "bot_not_admin")
    tr = run(A.trends(lim)); assert tr["stats"]["trending"] == 1 and tr["items"][0]["code"] == 8
    st = run(A.settings_info(Request(headers={"x-forwarded-proto": "https"}, url=type("U", (), {"scheme": "http"})()), sup))
    assert st["database"]["journal_mode"] == "wal" and st["security"]["https"] and st["security"]["bot_token_exposed_to_frontend"] is False
    assert "TEST_TOKEN" not in json.dumps(st) and st["backups"]["count"] >= 1
    assert c.execute("select count(*) from miniapp_audit").fetchone()[0] >= 3
    c.close()
