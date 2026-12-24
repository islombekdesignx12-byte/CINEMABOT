"""Reads the bot's own Fluent (.ftl) files so labels/captions have ONE source of truth."""
from __future__ import annotations

import html
import re
from functools import lru_cache
from pathlib import Path

LANGS = ("uz", "ru", "en")
_KEY = re.compile(r"^([A-Za-z][\w-]*)\s*=\s?(.*)$")
_VAR = re.compile(r"\{\s*\$(\w+)\s*\}")


def parse_ftl(text: str) -> dict[str, str]:
    out: dict[str, str] = {}
    key: str | None = None
    buf: list[str] = []

    def flush() -> None:
        nonlocal key, buf
        if key is not None:
            while buf and not buf[-1].strip():
                buf.pop()
            indents = [len(l) - len(l.lstrip()) for l in buf[1:] if l.strip()]
            cut = min(indents) if indents else 0
            lines = [buf[0].strip()] if buf and buf[0].strip() else []
            lines += [l[cut:] if l.strip() else "" for l in buf[1:]]
            out[key] = "\n".join(lines).strip("\n") if lines else ""
        key, buf = None, []

    for raw in text.splitlines():
        if raw.startswith("#"):
            flush()
            continue
        m = _KEY.match(raw)
        if m and not raw.startswith((" ", "\t")):
            flush()
            key, buf = m.group(1), [m.group(2)]
        elif key is not None and (raw.startswith((" ", "\t")) or not raw.strip()):
            buf.append(raw)
        else:
            flush()
    flush()
    return out


class Locales:
    def __init__(self, locales_dir: Path):
        self.messages: dict[str, dict[str, str]] = {}
        for lang in LANGS:
            p = locales_dir / lang / "LC_MESSAGES" / "txt.ftl"
            self.messages[lang] = parse_ftl(p.read_text(encoding="utf-8")) if p.exists() else {}
        self._fix_fallback()

    def _fix_fallback(self) -> None:
        en = self.messages.get("en", {})
        for lang in LANGS:
            for k, v in en.items():
                self.messages[lang].setdefault(k, v)

    def get(self, lang: str, key: str, **vars) -> str:
        lang = lang if lang in LANGS else "uz"
        tpl = self.messages[lang].get(key, "")
        return _VAR.sub(lambda m: str(vars.get(m.group(1), "")), tpl)

    def keys_with_prefix(self, prefix: str) -> list[str]:
        return [k[len(prefix):] for k in self.messages["en"] if k.startswith(prefix)]

    def labels(self, prefix: str, key: str) -> dict[str, str]:
        return {lang: self.messages[lang].get(f"{prefix}{key}") or key.replace("_", " ").title() for lang in LANGS}

    def match_keys(self, prefix: str, needle: str) -> list[str]:
        """Keys whose label (in any language) or key contains `needle` — used by search."""
        n = needle.casefold()
        found = []
        for key in self.keys_with_prefix(prefix):
            names = [key.replace("_", " ")] + list(self.labels(prefix, key).values())
            if any(n in name.casefold() for name in names):
                found.append(key)
        return found

    def movie_caption(self, lang: str, movie: dict) -> str:
        """Same card text the bot sends (`movie-card`), HTML-escaped."""
        esc = lambda v: html.escape(str(v if v is not None else ""))
        return self.get(
            lang, "movie-card",
            title=esc(movie["title"]),
            country=esc(self.messages[lang if lang in LANGS else "uz"].get(f"country-{movie['country']}", movie["country"])),
            genre=esc(self.messages[lang if lang in LANGS else "uz"].get(f"genre-{movie['genre']}", movie["genre"])),
            year=esc(movie["year"]), rating=esc(movie["rating"]), description=esc(movie["description"]),
        )[:1024]


@lru_cache(maxsize=1)
def get_locales() -> Locales:
    from .config import get_settings

    return Locales(get_settings().locales_dir)
