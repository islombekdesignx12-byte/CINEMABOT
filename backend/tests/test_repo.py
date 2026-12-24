import asyncio
import sqlite3
import time

import pytest

from app import repo

U = 8560459628


def run(coro):
    return asyncio.run(coro)


def raw(env):
    c = sqlite3.connect(env.db_path, timeout=10); c.row_factory = sqlite3.Row
    return c


def bot_add_movie(env, code, title, genre="action", country="usa", year=2026, rating=8.0):
    c = raw(env)
    c.execute("""INSERT INTO movies (code, title, genre, country, year, rating, description, file_id, created_at, created_by)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""", (code, title, genre, country, year, rating, "desc", f"FID{code}", int(time.time()), 1))
    c.commit(); c.close()


def test_existing_movies_visible_and_no_file_id_leak(env):
    c = raw(env); n = c.execute("select count(*) from movies").fetchone()[0]; c.close()
    r = run(repo.list_movies(U, page_size=50))
    assert r["total"] == n == len(r["items"]) and n >= 8
    assert all("file_id" not in m for m in r["items"])
    assert {"code", "title", "genre", "country", "year", "rating", "likes_count", "is_favorite", "poster_url"} <= set(r["items"][0])


def test_movie_added_by_bot_appears_instantly_and_deletion_disappears(env):
    """THE core requirement: bot writes -> Mini App reads, no sync step."""
    assert run(repo.get_movie(U, 105)) is None
    bot_add_movie(env, 105, "Test Movie", "action", "usa", 2026)
    m = run(repo.get_movie(U, 105))
    assert m["title"] == "Test Movie" and m["year"] == 2026
    assert any(x["code"] == 105 for x in run(repo.list_movies(U, sort="new"))["items"][:1])
    c = raw(env); c.execute("update movies set title='Edited' where code=105"); c.commit()
    assert run(repo.get_movie(U, 105))["title"] == "Edited"
    c.execute("delete from movies where code=105"); c.commit(); c.close()
    assert run(repo.get_movie(U, 105)) is None


def test_filters_sort_pagination(env):
    all_ = run(repo.list_movies(U, page_size=50))["items"]
    g = run(repo.list_movies(U, genre="adventure"))["items"]
    assert g and all(m["genre"] == "adventure" for m in g) and len(g) == sum(m["genre"] == "adventure" for m in all_)
    assert all(m["year"] == 1990 for m in run(repo.list_movies(U, year=1990))["items"])
    rated = [m["rating"] for m in run(repo.list_movies(U, sort="rating"))["items"]]
    assert rated == sorted(rated, reverse=True)
    p1 = run(repo.list_movies(U, page=1, page_size=3)); p2 = run(repo.list_movies(U, page=2, page_size=3))
    assert p1["has_more"] and not set(m["code"] for m in p1["items"]) & set(m["code"] for m in p2["items"])
    assert run(repo.list_movies(U, page=99, page_size=3))["items"] == []


def test_search_title_code_genre_country_year_unicode(env):
    bot_add_movie(env, 777, "Qaldirg'och ТЕСТ", "drama", "uzbekistan", 2011)
    t = lambda q: [m["code"] for m in run(repo.list_movies(U, q=q, sort="relevance"))["items"]]
    assert 777 in t("qaldirg")
    assert 777 in t("тест") and 777 in t("ТеСт")            # Cyrillic, case-insensitive (SQLite LIKE alone fails here)
    assert t("777")[0] == 777                                # exact code ranks first
    assert 777 in t("2011")                                  # year
    assert 777 in t("drama") and 777 in t("Drama")           # genre key
    assert 777 in t("o'zbekiston")                           # country label from the bot's uz locale
    assert 1 in t("jangari")                                 # genre label: action -> 'Jangari'
    assert t("100%") == [] and t("%") == []                  # LIKE wildcards are escaped, not injected
    assert 1 in t("jang") and 1 not in t("j_ng") and 1 not in t("j%g")
    assert t("'; DROP TABLE movies;--") == []
    assert run(repo.list_movies(U, page_size=50))["total"] >= 9


def test_favorites_use_bots_likes_table_both_ways(env):
    c0 = raw(env); c0.execute("delete from likes where user_id=?", (U,)); c0.commit(); c0.close()   # start from a clean slate for this user
    assert run(repo.add_favorite(U, 1)) is True
    assert run(repo.add_favorite(U, 1)) is False              # idempotent, same PK as bot (user_id, movie_code)
    assert run(repo.add_favorite(U, 99999)) is None
    c = raw(env)
    assert c.execute("select count(*) from likes where user_id=? and movie_code=1", (U,)).fetchone()[0] == 1   # bot sees it
    # a like made through the BOT shows up in the Mini App
    c.execute("INSERT INTO likes (user_id, movie_code, created_at) VALUES (?, 2, ?)", (U, int(time.time()))); c.commit()
    favs = run(repo.list_favorites(U))
    assert {m["code"] for m in favs["items"]} == {1, 2} and all(m["is_favorite"] for m in favs["items"])
    assert run(repo.remove_favorite(U, 1)) is True and run(repo.remove_favorite(U, 1)) is False
    assert c.execute("select count(*) from likes where user_id=? and movie_code=1", (U,)).fetchone()[0] == 0
    assert run(repo.likes_count(2)) == c.execute("select count(*) from likes where movie_code=2").fetchone()[0]
    c.close()


def test_trending_flag_from_bot(env):
    c = raw(env)
    base = {r[0] for r in c.execute("select code from movies where is_trending=1")}          # real data: movie 8 already trending
    c.execute("update movies set is_trending=1 where code in (1,2)"); c.commit()
    codes = {m["code"] for m in run(repo.list_movies(U, trending=True))["items"]}
    assert codes == base | {1, 2}
    c.execute("update movies set is_trending=0 where code=1"); c.commit(); c.close()          # bot removes a trend -> gone here too
    assert 1 not in {m["code"] for m in run(repo.list_movies(U, trending=True))["items"]}
    h = run(repo.home(U))
    assert 2 in {m["code"] for m in h["trending"]} and h["featured"] and h["latest"] and h["popular"]


def test_facets_and_home_genres(env):
    f = run(repo.facets())
    assert len(f["genres"]) >= 18 and f["genres"][0]["labels"]["uz"]
    assert sum(g["count"] for g in f["genres"]) == run(repo.list_movies(U, page_size=1))["total"]
    assert 1990 in f["years"]


def test_login_creates_missing_user_and_language_roundtrip(env):
    u = run(repo.login_user(31337, "newbie", "New Bie", "ru"))
    assert u["language"] == "ru" and u["is_blocked"] == 0
    run(repo.set_language(31337, "en"))
    assert run(repo.get_user(31337))["language"] == "en"            # same column the bot's i18n middleware reads
    assert run(repo.login_user(31337, "newbie", "New Bie", "uz"))["language"] == "en"   # existing prefs not overwritten
    assert run(repo.login_user(1, "x", "x", "zz"))["language"] in ("uz", "ru", "en")


def test_roles_match_bot_logic(env):
    assert run(repo.role_of(8560459628)) == "super"
    assert run(repo.role_of(5041903465)) == "limited"      # row in admins table
    assert run(repo.role_of(123)) is None


def test_activity_recorded_once_per_day(env):
    run(repo.login_user(555, "a", "A", "uz"))
    run(repo.touch_activity(555, "a2", "A2")); run(repo.touch_activity(555, "a2", "A2"))
    c = raw(env)
    assert c.execute("select count(*) from miniapp_activity where user_id=555").fetchone()[0] == 1
    assert c.execute("select username from users where user_id=555").fetchone()[0] == "a2"
    c.close()
