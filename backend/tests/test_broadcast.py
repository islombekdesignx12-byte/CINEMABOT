import asyncio
import sqlite3
import time

import pytest

from app import broadcast, deps, repo
from app.broadcast import BroadcastError

ADMIN = 8560459628


def raw(env):
    c = sqlite3.connect(env.db_path, timeout=10); c.row_factory = sqlite3.Row
    return c


async def wait_done(bid, timeout=10):
    t0 = time.time()
    while time.time() - t0 < timeout:
        b = await broadcast.get(bid)
        if b["status"] not in ("running",):
            return b
        await asyncio.sleep(0.05)
    raise AssertionError("broadcast did not finish")


def test_full_broadcast_stats_and_flags(env, fake_tg, monkeypatch):
    monkeypatch.setattr(broadcast, "SEND_DELAY", 0)
    c = raw(env)
    users = [r[0] for r in c.execute("select user_id from users where is_blocked=0 order by user_id")]
    blocked_uid, bad_uid, retry_uid = users[0], users[1], users[2]
    fake_tg.send_behaviour[blocked_uid] = (403, "Forbidden: bot was blocked by the user")
    fake_tg.send_behaviour[bad_uid] = (400, "Bad Request: chat not found")
    fake_tg.send_behaviour[retry_uid] = (429, "Too Many Requests")

    async def main():
        tg = deps.get_tg()
        b = await broadcast.create_draft(ADMIN, "Salom <b>hammaga</b>", False, broadcast.validate_buttons([{"text": "Ochish", "url": "https://t.me/x"}]), None)
        assert b["status"] == "draft" and b["total"] == len(users)
        await broadcast.send_test(tg, b["id"], ADMIN)
        assert fake_tg.send_log[-1][1]["chat_id"] == ADMIN                  # preview goes to the admin only
        assert len([1 for m, p in fake_tg.send_log if m == "sendMessage"]) == 1
        started = await broadcast.confirm(tg, b["id"], ADMIN)
        assert started["status"] == "running"
        with pytest.raises(BroadcastError) as e:                              # a second confirm can never double-send
            await broadcast.confirm(tg, b["id"], ADMIN)
        assert e.value.status == 409
        return await wait_done(b["id"])

    done = asyncio.run(main())
    assert done["status"] == "done" and done["total"] == len(users)
    assert done["blocked"] == 1 and done["failed"] == 1 and done["sent"] == len(users) - 2   # 429 was retried and delivered
    assert done["sent"] + done["failed"] + done["blocked"] == len(users) and done["progress"] == 1.0
    sent_to = [p["chat_id"] for m, p in fake_tg.send_log[1:] if m == "sendMessage"]
    assert sent_to.count(users[3]) == 1                                       # exactly once
    assert c.execute("select is_blocked from users where user_id=?", (blocked_uid,)).fetchone()[0] == 1   # same as bot behaviour
    kb = [p for m, p in fake_tg.send_log if m == "sendMessage" and p["chat_id"] == users[3]][0]["reply_markup"]
    assert kb["inline_keyboard"][0][0] == {"text": "Ochish", "url": "https://t.me/x"}


def test_photo_uploaded_once_then_file_id_reused(env, fake_tg, monkeypatch, tmp_path):
    monkeypatch.setattr(broadcast, "SEND_DELAY", 0)
    img = tmp_path / "p.jpg"; img.write_bytes(b"\xff\xd8\xff" + b"0" * 100)

    async def main():
        b = await broadcast.create_draft(ADMIN, "caption", False, [], img)
        await broadcast.confirm(deps.get_tg(), b["id"], ADMIN)
        return await wait_done(b["id"])

    done = asyncio.run(main())
    photos = [p for m, p in fake_tg.send_log if m == "sendPhoto"]
    assert done["sent"] == len(photos) >= 3
    assert photos[0].get("_multipart") is True                                # first send = real upload
    assert all(p.get("photo") == "PHOTO_FILE_ID" for p in photos[1:])         # rest reuse Telegram's file_id


def test_cancel_running_broadcast(env, fake_tg, monkeypatch):
    c = raw(env)
    for i in range(80):
        c.execute("insert into users (user_id, username, full_name, created_at) values (?,?,?,?)", (9_000_000 + i, None, "x", int(time.time())))
    c.commit()
    fake_tg.delay = 0.02
    monkeypatch.setattr(broadcast, "SEND_DELAY", 0)

    async def main():
        b = await broadcast.create_draft(ADMIN, "x", False, [], None)
        await broadcast.confirm(deps.get_tg(), b["id"], ADMIN)
        await asyncio.sleep(0.4)
        await broadcast.cancel(b["id"], ADMIN)
        return await wait_done(b["id"]), b["total"]

    done, total = asyncio.run(main())
    assert done["status"] == "cancelled" and 0 < done["sent"] < total


def test_validation_and_ownership(env):
    async def main():
        for bad in ("", "x" * 4097):
            with pytest.raises(BroadcastError):
                await broadcast.create_draft(ADMIN, bad, False, [], None)
        with pytest.raises(BroadcastError):
            broadcast.validate_buttons([{"text": "x", "url": "javascript:alert(1)"}])
        with pytest.raises(BroadcastError):
            broadcast.validate_buttons([{"text": "", "url": "https://a.b"}])
        b = await broadcast.create_draft(ADMIN, "ok", False, [], None)
        with pytest.raises(BroadcastError):                                      # another admin cannot confirm/cancel it
            await broadcast.confirm(deps.get_tg(), b["id"], 1)
        with pytest.raises(BroadcastError):
            await broadcast.cancel(b["id"], 1)
        assert (await broadcast.cancel(b["id"], ADMIN))["status"] == "cancelled"
        with pytest.raises(BroadcastError):
            await broadcast.confirm(deps.get_tg(), b["id"], ADMIN)               # cancelled drafts cannot be sent

    asyncio.run(main())


def test_restart_marks_running_as_interrupted_not_resumed(env):
    c = raw(env)
    c.execute("insert into miniapp_broadcasts (admin_id,text,status,created_at) values (1,'x','running',1)"); c.commit()
    asyncio.run(broadcast.mark_interrupted_on_startup())
    assert c.execute("select status from miniapp_broadcasts").fetchone()[0] == "interrupted"
