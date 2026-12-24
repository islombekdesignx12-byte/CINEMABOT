import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from 'react';
import * as API from '../api';
import type { Channel, CountryItem, GenreItem, Lang, Me, Movie } from '../api';
import { ApiError } from '../api';
import { translate, normLang, pickLabel, type Key } from '../i18n';
import { readStore, writeStore } from '../lib/storage';
import { haptic, tgUser } from '../lib/tg';
import { useOnline } from './useOnline';

export interface ToastMsg {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
  sub?: string;
}

interface FavState {
  is: boolean;
  likes: number;
}

export interface Fatal {
  code: string;
  message: string;
}

interface AppCtx {
  me: Me | null;
  lang: Lang;
  setLang: (l: Lang) => Promise<void>;
  t: (key: Key, vars?: Record<string, string | number>) => string;
  genres: GenreItem[];
  countries: CountryItem[];
  years: number[];
  genreLabel: (key: string | null | undefined) => string;
  countryLabel: (key: string | null | undefined) => string;
  gate: Channel[] | null;
  setGate: (c: Channel[] | null) => void;
  fatal: Fatal | null;
  online: boolean;
  epoch: number;
  reload: () => void;
  refreshMe: () => Promise<void>;
  favVersion: number;
  isFav: (m: Movie) => boolean;
  likesOf: (m: Movie) => number;
  toggleFav: (m: Movie) => Promise<void>;
  toasts: ToastMsg[];
  toast: (text: string, kind?: ToastMsg['kind'], sub?: string) => void;
  dismissToast: (id: number) => void;
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('AppProvider missing');
  return c;
}

export function initialLang(): Lang {
  return normLang(readStore('is_lang')) ?? normLang(tgUser()?.language_code) ?? 'uz';
}

let toastId = 1;

export function AppProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [lang, setLangState] = useState<Lang>(initialLang);
  const [genres, setGenres] = useState<GenreItem[]>([]);
  const [countries, setCountries] = useState<CountryItem[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [gate, setGate] = useState<Channel[] | null>(null);
  const [fatal, setFatal] = useState<Fatal | null>(null);
  const [epoch, setEpoch] = useState(0);
  const [favs, setFavs] = useState<Record<number, FavState>>({});
  const [favVersion, setFavVersion] = useState(0);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const online = useOnline();
  const favRef = useRef(favs);
  favRef.current = favs;
  const langRef = useRef(lang);
  langRef.current = lang;

  const t = useCallback<AppCtx['t']>((k, v) => translate(langRef.current === lang ? lang : lang, k, v), [lang]);

  const dismissToast = useCallback((id: number) => setToasts((x) => x.filter((m) => m.id !== id)), []);
  const toast = useCallback<AppCtx['toast']>((text, kind = 'info', sub) => {
    const id = toastId++;
    setToasts((x) => [...x.slice(-1), { id, kind, text, sub }]);
    window.setTimeout(() => dismissToast(id), 3200);
  }, [dismissToast]);

  useEffect(() => {
    API.onGate((channels) => setGate(channels));
    API.onFatal((code, message) => setFatal({ code, message }));
  }, []);

  const loadBoot = useCallback(async () => {
    const [m, g, c] = await Promise.allSettled([API.getMe(), API.getGenres(), API.getCountries()]);
    if (m.status === 'fulfilled') {
      setMe(m.value);
      const l = normLang(m.value.language);
      if (l) {
        setLangState(l);
        writeStore('is_lang', l);
      }
      if (m.value.subscription && m.value.subscription.ok === false) setGate(m.value.subscription.missing ?? []);
    }
    if (g.status === 'fulfilled') setGenres(g.value.items ?? []);
    if (c.status === 'fulfilled') {
      setCountries(c.value.items ?? []);
      setYears((c.value.years ?? []).slice().sort((a, b) => b - a));
    }
  }, []);

  useEffect(() => {
    void loadBoot();
  }, [loadBoot, epoch]);

  // Refresh the basics when the connection comes back.
  const wasOnline = useRef(true);
  useEffect(() => {
    if (online && !wasOnline.current) setEpoch((e) => e + 1);
    wasOnline.current = online;
  }, [online]);

  const refreshMe = useCallback(async () => {
    try {
      setMe(await API.getMe());
    } catch {
      /* keep stale */
    }
  }, []);

  const setLang = useCallback(async (l: Lang) => {
    const prev = langRef.current;
    if (l === prev) return;
    setLangState(l);
    writeStore('is_lang', l);
    try {
      await API.setLanguage(l);
      setMe((m) => (m ? { ...m, language: l } : m));
      haptic.success();
    } catch (e) {
      setLangState(prev);
      writeStore('is_lang', prev);
      haptic.error();
      toast(translate(prev, e instanceof ApiError && e.code === 'network' ? 'err.network' : 'err.generic'), 'error');
    }
  }, [toast]);

  const isFav = useCallback((m: Movie) => favs[m.code]?.is ?? m.is_favorite, [favs]);
  const likesOf = useCallback((m: Movie) => favs[m.code]?.likes ?? m.likes_count, [favs]);

  const toggleFav = useCallback(async (m: Movie) => {
    const cur = favRef.current[m.code] ?? { is: m.is_favorite, likes: m.likes_count };
    const next: FavState = { is: !cur.is, likes: Math.max(0, cur.likes + (cur.is ? -1 : 1)) };
    setFavs((f) => ({ ...f, [m.code]: next }));
    setFavVersion((v) => v + 1);
    haptic[next.is ? 'success' : 'tap']();
    try {
      const res = cur.is ? await API.removeFavorite(m.code) : await API.addFavorite(m.code);
      setFavs((f) => ({ ...f, [m.code]: { is: res.is_favorite, likes: res.likes_count } }));
      setMe((x) => (x ? { ...x, stats: { ...x.stats, favorites: Math.max(0, x.stats.favorites + (res.is_favorite === cur.is ? 0 : res.is_favorite ? 1 : -1)) } } : x));
    } catch (e) {
      setFavs((f) => ({ ...f, [m.code]: cur }));
      setFavVersion((v) => v + 1);
      haptic.error();
      toast(translate(langRef.current, e instanceof ApiError && e.code === 'network' ? 'err.network' : 'err.generic'), 'error');
    }
  }, [toast]);

  const genreLabel = useCallback((key: string | null | undefined) => {
    if (!key) return '';
    const g = genres.find((x) => x.key === key);
    return pickLabel(g?.labels, key, lang);
  }, [genres, lang]);
  const countryLabel = useCallback((key: string | null | undefined) => {
    if (!key) return '';
    const c = countries.find((x) => x.key === key);
    return pickLabel(c?.labels, key, lang);
  }, [countries, lang]);

  const value = useMemo<AppCtx>(() => ({
    me, lang, setLang, t, genres, countries, years, genreLabel, countryLabel, gate, setGate, fatal, online,
    epoch, reload: () => setEpoch((e) => e + 1), refreshMe, favVersion, isFav, likesOf, toggleFav,
    toasts, toast, dismissToast,
  }), [me, lang, setLang, t, genres, countries, years, genreLabel, countryLabel, gate, fatal, online, epoch,
    refreshMe, favVersion, isFav, likesOf, toggleFav, toasts, toast, dismissToast]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
