import asyncio

import pytest

from app.stream import RangeNotSatisfiable, build_stream, parse_range
from app.telegram import TelegramClient, TelegramError


def test_parse_range():
    assert parse_range(None, 100) is None
    assert parse_range("bytes=0-", 100) == (0, 99)
    assert parse_range("bytes=10-19", 100) == (10, 19)
    assert parse_range("bytes=90-500", 100) == (90, 99)
    assert parse_range("bytes=-10", 100) == (90, 99)
    assert parse_range("bytes=0-1,5-6", 100) is None        # multi-range ignored -> full body
    assert parse_range("garbage", 100) is None
    with pytest.raises(RangeNotSatisfiable):
        parse_range("bytes=100-", 100)
    with pytest.raises(RangeNotSatisfiable):
        parse_range("bytes=-0", 100)


def client(fake_tg):
    return TelegramClient("123456789:TEST_TOKEN_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", fake_tg.url)


def collect(res):
    return b"".join(res.body)


def test_full_download_streams_exact_bytes(fake_tg):
    fake_tg.support_range = True
    r = build_stream(client(fake_tg), "videos/file_1.mp4", len(fake_tg.file_bytes), None)
    assert r.status == 200 and r.headers["Content-Type"] == "video/mp4" and r.headers["Accept-Ranges"] == "bytes"
    assert r.headers["Content-Length"] == str(len(fake_tg.file_bytes))
    assert collect(r) == fake_tg.file_bytes


@pytest.mark.parametrize("upstream_range", [True, False])
def test_range_requests_both_upstream_modes(fake_tg, upstream_range):
    """iOS Safari needs 206. Works whether Telegram honours Range or ignores it (we then skip server-side)."""
    fake_tg.support_range = upstream_range
    data = fake_tg.file_bytes
    for hdr, (a, b) in [("bytes=0-1", (0, 1)), ("bytes=1000-1999", (1000, 1999)), ("bytes=999000-", (999000, len(data) - 1)), ("bytes=-500", (len(data) - 500, len(data) - 1))]:
        r = build_stream(client(fake_tg), "videos/file_1.mp4", len(data), hdr)
        assert r.status == 206, hdr
        assert r.headers["Content-Range"] == f"bytes {a}-{b}/{len(data)}"
        body = collect(r)
        assert body == data[a:b + 1] and r.headers["Content-Length"] == str(len(body))


def test_unsatisfiable_range(fake_tg):
    with pytest.raises(RangeNotSatisfiable):
        build_stream(client(fake_tg), "videos/file_1.mp4", len(fake_tg.file_bytes), "bytes=5000000-")


def test_local_bot_api_server_file_on_disk(tmp_path, fake_tg):
    p = tmp_path / "movie.mkv"; p.write_bytes(b"0123456789" * 100)
    r = build_stream(client(fake_tg), str(p), None, "bytes=5-14")
    assert r.status == 206 and collect(r) == b"56789" + b"01234" and r.headers["Content-Type"] == "video/x-matroska"
    r = build_stream(client(fake_tg), str(p), None, None)
    assert r.status == 200 and len(collect(r)) == 1000


def test_get_file_too_big_is_detected(fake_tg):
    fake_tg.too_big_file_ids.add("BIG")
    with pytest.raises(TelegramError) as e:
        client(fake_tg).get_file("BIG")
    assert e.value.too_big


def test_network_error_does_not_leak_token():
    c = TelegramClient("123456789:TEST_TOKEN_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "http://127.0.0.1:9")
    with pytest.raises(TelegramError) as e:
        c.get_file("x")
    assert "TEST_TOKEN" not in str(e.value)
