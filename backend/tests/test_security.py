import time

import pytest

from app.security import AuthError, RateLimiter, make_stream_token, scrub, verify_init_data, verify_stream_token
from conftest import TOKEN, make_init_data


def test_valid_init_data():
    info = verify_init_data(make_init_data(42), TOKEN, 3600)
    assert info["user"]["id"] == 42


def test_tampered_user_id_rejected():
    raw = make_init_data(42)
    forged = raw.replace("%22id%22%3A42", "%22id%22%3A8560459628")
    assert forged != raw
    with pytest.raises(AuthError) as e:
        verify_init_data(forged, TOKEN, 3600)
    assert e.value.code == "invalid_signature"


def test_wrong_bot_token_rejected():
    with pytest.raises(AuthError):
        verify_init_data(make_init_data(42, token="999:OTHER_TOKEN_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"), TOKEN, 3600)


def test_missing_hash_and_garbage():
    for bad in ("", "user=1", "auth_date=1&user=%7B%7D", "a=1&a=2&hash=x", "x" * 9000):
        with pytest.raises(AuthError):
            verify_init_data(bad, TOKEN, 3600)


def test_expired_and_future():
    with pytest.raises(AuthError) as e:
        verify_init_data(make_init_data(42, auth_date=int(time.time()) - 7200), TOKEN, 3600)
    assert e.value.code == "init_data_expired"
    with pytest.raises(AuthError):
        verify_init_data(make_init_data(42, auth_date=int(time.time()) + 3600), TOKEN, 3600)


def test_bot_users_rejected():
    with pytest.raises(AuthError):
        verify_init_data(make_init_data(42, is_bot=True), TOKEN, 3600)


def test_stream_token():
    sec = b"k"
    t = make_stream_token(sec, 5, 105, 60)
    assert verify_stream_token(sec, t, 105) == 5
    with pytest.raises(AuthError):
        verify_stream_token(sec, t, 106)                       # other movie
    with pytest.raises(AuthError):
        verify_stream_token(b"other", t, 105)                  # other key
    with pytest.raises(AuthError):
        verify_stream_token(sec, t.replace("5.105", "6.105"), 105)  # other user
    expired = make_stream_token(sec, 5, 105, 60, now=time.time() - 120)
    with pytest.raises(AuthError) as e:
        verify_stream_token(sec, expired, 105)
    assert e.value.code == "token_expired"


def test_rate_limiter():
    rl = RateLimiter()
    assert all(rl.allow("a", 3) for _ in range(3))
    assert not rl.allow("a", 3)
    assert rl.allow("b", 3)


def test_scrub_removes_token_and_hash():
    s = scrub("GET /file/bot123456789:ABCDEFGHIJKLMNOPQRSTUVWXYZ012345/x.mp4 hash=" + "a" * 64)
    assert "ABCDEFGHIJ" not in s and "a" * 64 not in s
