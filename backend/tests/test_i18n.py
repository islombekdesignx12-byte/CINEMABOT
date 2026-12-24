from app.i18n import Locales, get_locales, parse_ftl


def test_parse_multiline_and_vars(env):
    loc = get_locales()
    cap = loc.get("ru", "movie-card", title="X", country="C", genre="G", year=2020, rating=8.5, description="D")
    assert "🎬 <b>X</b>" in cap and "Страна: C" in cap and "📝 D" in cap and "\n\n" in cap
    assert loc.get("uz", "movie-like-button", count=7) == "❤️ Like (7)"
    assert "Лайк (3)" in loc.get("ru", "movie-like-button", count=3)


def test_labels_come_from_bot_locales(env):
    loc = get_locales()
    assert loc.labels("genre-", "action") == {"uz": "Jangari", "ru": "Боевик", "en": "Action"}
    assert len(loc.keys_with_prefix("genre-")) == 18 and len(loc.keys_with_prefix("country-")) == 20


def test_match_keys_any_language(env):
    loc = get_locales()
    assert loc.match_keys("genre-", "jangari") == ["action"]
    assert "action" in loc.match_keys("genre-", "боев")
    assert loc.match_keys("country-", "aqsh") == ["usa"]


def test_caption_escapes_html(env):
    cap = get_locales().movie_caption("uz", {"title": "<b>x</b>", "country": "usa", "genre": "action", "year": 1, "rating": 1, "description": "a&b"})
    assert "&lt;b&gt;" in cap and "a&amp;b" in cap


def test_parse_ftl_simple():
    assert parse_ftl("a = hello\n# c\nb =\n    l1\n    l2\n")== {"a": "hello", "b": "l1\nl2"}
