import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, isAbort, type Movie, type Page } from '../api';

type Fetcher = (page: number, signal: AbortSignal) => Promise<Page<Movie>>;

interface State {
  items: Movie[];
  page: number;
  hasMore: boolean;
  total: number;
  loading: boolean;
  error: ApiError | null;
  loaded: boolean;
}

const EMPTY: State = { items: [], page: 0, hasMore: true, total: 0, loading: false, error: null, loaded: false };

/** Backend-paginated infinite list. `key` identifies the query: changing it resets the list. */
export function useInfinite(key: string, fetcher: Fetcher, enabled = true) {
  const [s, setS] = useState<State>(EMPTY);
  const fetchRef = useRef(fetcher);
  fetchRef.current = fetcher;
  const stateRef = useRef(s);
  stateRef.current = s;
  const ctl = useRef<AbortController | null>(null);
  const gen = useRef(0);
  const [node, setNode] = useState<Element | null>(null);

  const load = useCallback(async (page: number, g: number) => {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    setS((p) => ({ ...p, loading: true, error: null }));
    try {
      const res = await fetchRef.current(page, c.signal);
      if (g !== gen.current) return;
      setS((p) => {
        const seen = new Set(p.items.map((m) => m.code));
        const add = (res.items ?? []).filter((m) => !seen.has(m.code));
        return {
          items: page === 1 ? res.items ?? [] : [...p.items, ...add],
          page: res.page ?? page,
          hasMore: !!res.has_more,
          total: res.total ?? 0,
          loading: false,
          error: null,
          loaded: true,
        };
      });
    } catch (e) {
      if (isAbort(e) || g !== gen.current) return;
      setS((p) => ({ ...p, loading: false, loaded: true, hasMore: p.items.length ? p.hasMore : false, error: e instanceof ApiError ? e : new ApiError(0, 'network', String(e)) }));
    }
  }, []);

  useEffect(() => {
    gen.current += 1;
    ctl.current?.abort();
    if (!enabled) {
      setS(EMPTY);
      return;
    }
    setS({ ...EMPTY, loading: true });
    void load(1, gen.current);
    return () => ctl.current?.abort();
  }, [key, enabled, load]);

  const more = useCallback(() => {
    const st = stateRef.current;
    if (st.loading || !st.hasMore || st.error || !st.loaded) return;
    void load(st.page + 1, gen.current);
  }, [load]);

  const retry = useCallback(() => {
    const st = stateRef.current;
    if (st.items.length) {
      void load(st.page + 1, gen.current);
    } else {
      gen.current += 1;
      void load(1, gen.current);
    }
  }, [load]);

  const reload = useCallback(() => {
    gen.current += 1;
    setS((p) => ({ ...p, loading: true, error: null }));
    void load(1, gen.current);
  }, [load]);

  // Re-arm the observer after every page so a short list still fills the screen.
  useEffect(() => {
    if (!node || !enabled || !s.hasMore || s.loading || s.error || !s.loaded) return;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) more();
      },
      { rootMargin: '500px 0px' },
    );
    io.observe(node);
    return () => io.disconnect();
  }, [node, enabled, s.hasMore, s.loading, s.error, s.loaded, s.items.length, more]);

  return { ...s, sentinelRef: setNode, retry, reload };
}
