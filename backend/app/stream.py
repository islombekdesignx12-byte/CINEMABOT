"""Streams a Telegram-hosted video to the browser WITHOUT loading it into memory.

* Supports HTTP Range (needed by iOS Safari and for seeking).
* If upstream honours Range -> we pass it through (206).
* If upstream ignores Range -> we skip bytes server-side (costs traffic, but works).
* With a local Telegram Bot API server (`--local`) getFile returns a disk path -> real seeks, zero traffic.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path
from typing import Iterator

from .telegram import TelegramClient, TelegramError

CHUNK = 256 * 1024
MIME = {".mp4": "video/mp4", ".m4v": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm",
        ".mkv": "video/x-matroska"}
_RANGE = re.compile(r"^bytes=(\d*)-(\d*)$")


class RangeNotSatisfiable(Exception):
    def __init__(self, size: int | None):
        self.size = size


@dataclass
class StreamResult:
    status: int
    headers: dict[str, str]
    body: Iterator[bytes]


def parse_range(header: str | None, size: int | None) -> tuple[int, int | None] | None:
    """-> (start, end_inclusive|None) | None (no/ignored range). Raises RangeNotSatisfiable."""
    if not header:
        return None
    m = _RANGE.match(header.strip())
    if not m or (m.group(1) == "" and m.group(2) == ""):
        return None  # malformed or multi-range: ignore and serve the whole file
    a, b = m.groups()
    if a == "":  # suffix: last N bytes
        if size is None:
            return None
        n = min(int(b), size)
        if n == 0:
            raise RangeNotSatisfiable(size)
        return size - n, size - 1
    start = int(a)
    end = int(b) if b else None
    if size is not None:
        if start >= size:
            raise RangeNotSatisfiable(size)
        end = min(end, size - 1) if end is not None else size - 1
    elif end is not None and end < start:
        raise RangeNotSatisfiable(size)
    return start, end


def guess_mime(file_path: str) -> str:
    return MIME.get(Path(file_path).suffix.lower(), "video/mp4")


def _base_headers(file_path: str) -> dict[str, str]:
    return {"Content-Type": guess_mime(file_path), "Accept-Ranges": "bytes",
            "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"}


def _local_iter(path: Path, start: int, length: int) -> Iterator[bytes]:
    with path.open("rb") as fh:
        fh.seek(start)
        left = length
        while left > 0:
            chunk = fh.read(min(CHUNK, left))
            if not chunk:
                break
            left -= len(chunk)
            yield chunk


def _remote_iter(resp, skip: int, limit: int | None) -> Iterator[bytes]:
    try:
        for chunk in resp.iter_content(CHUNK):
            if skip:
                if len(chunk) <= skip:
                    skip -= len(chunk)
                    continue
                chunk, skip = chunk[skip:], 0
            if limit is not None:
                if limit <= 0:
                    break
                if len(chunk) > limit:
                    chunk = chunk[:limit]
                limit -= len(chunk)
            if chunk:
                yield chunk
            if limit is not None and limit <= 0:
                break
    finally:
        resp.close()  # also runs when the client disconnects (generator closed)


def build_stream(client: TelegramClient, file_path: str, size: int | None, range_header: str | None) -> StreamResult:
    headers = _base_headers(file_path)

    # ---- local Bot API server: file lives on disk
    if file_path.startswith("/") and Path(file_path).is_file():
        p = Path(file_path)
        total = p.stat().st_size
        rng = parse_range(range_header, total)
        if rng is None:
            headers["Content-Length"] = str(total)
            return StreamResult(200, headers, _local_iter(p, 0, total))
        start, end = rng
        end = total - 1 if end is None else end
        headers["Content-Range"] = f"bytes {start}-{end}/{total}"
        headers["Content-Length"] = str(end - start + 1)
        return StreamResult(206, headers, _local_iter(p, start, end - start + 1))

    # ---- cloud Bot API: proxy the HTTP download
    rng = parse_range(range_header, size)
    upstream_range = None
    if rng is not None:
        upstream_range = f"bytes={rng[0]}-{'' if rng[1] is None else rng[1]}"
    resp = client.open_file(file_path, upstream_range)

    if resp.status_code == 416:
        resp.close()
        raise RangeNotSatisfiable(size)
    if resp.status_code not in (200, 206):
        code = resp.status_code
        resp.close()
        raise TelegramError(code, "upstream file download failed")

    clen = resp.headers.get("Content-Length")
    if resp.status_code == 206:
        m = re.match(r"bytes (\d+)-(\d+)/(\d+|\*)", resp.headers.get("Content-Range", ""))
        if m:
            headers["Content-Range"] = resp.headers["Content-Range"]
        if clen:
            headers["Content-Length"] = clen
        return StreamResult(206, headers, _remote_iter(resp, 0, None))

    # upstream sent 200 (full file)
    total = int(clen) if clen and clen.isdigit() else size
    if rng is None:
        if total is not None:
            headers["Content-Length"] = str(total)
        return StreamResult(200, headers, _remote_iter(resp, 0, None))
    start, end = rng
    if total is None:  # cannot build a valid Content-Range -> fall back to the whole file
        return StreamResult(200, headers, _remote_iter(resp, 0, None))
    end = total - 1 if end is None else min(end, total - 1)
    if start >= total:
        resp.close()
        raise RangeNotSatisfiable(total)
    headers["Content-Range"] = f"bytes {start}-{end}/{total}"
    headers["Content-Length"] = str(end - start + 1)
    return StreamResult(206, headers, _remote_iter(resp, start, end - start + 1))
