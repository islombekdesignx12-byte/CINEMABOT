import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Movie, SortKey } from '../api';
import { useBackHandler } from '../lib/back';

export type TabName = 'home' | 'catalog' | 'favorites' | 'profile';
export interface PageRoute {
  id: number;
  name: 'search' | 'movie' | 'player';
  code?: number;
  movie?: Movie;
}
export interface TabParams {
  nonce: number;
  genre?: string;
  sort?: SortKey;
  trending?: boolean;
}

interface RouterCtx {
  tab: TabName;
  stack: PageRoute[];
  dir: 1 | -1;
  visited: TabName[];
  tabParams: Partial<Record<TabName, TabParams>>;
  goTab: (t: TabName, params?: Omit<TabParams, 'nonce'>) => void;
  push: (r: Omit<PageRoute, 'id'>) => void;
  back: () => void;
}

const Ctx = createContext<RouterCtx | null>(null);
const ActiveCtx = createContext(true);
export const ActiveProvider = ActiveCtx.Provider;
export const useActive = () => useContext(ActiveCtx);

export function useRouter(): RouterCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('Router missing');
  return c;
}

let rid = 1;

export function RouterProvider({ children }: { children: ReactNode }) {
  const [tab, setTab] = useState<TabName>('home');
  const [stack, setStack] = useState<PageRoute[]>([]);
  const [dir, setDir] = useState<1 | -1>(1);
  const [visited, setVisited] = useState<TabName[]>(['home']);
  const [tabParams, setTabParams] = useState<Partial<Record<TabName, TabParams>>>({});

  const goTab = useCallback<RouterCtx['goTab']>((t, params) => {
    setDir(1);
    setTab(t);
    setStack([]);
    setVisited((v) => (v.includes(t) ? v : [...v, t]));
    if (params) setTabParams((p) => ({ ...p, [t]: { ...params, nonce: rid++ } }));
  }, []);
  const push = useCallback<RouterCtx['push']>((r) => {
    setDir(1);
    setStack((s) => (s.length > 6 ? s : [...s, { ...r, id: rid++ }]));
  }, []);
  const back = useCallback(() => {
    setDir(-1);
    setStack((s) => s.slice(0, -1));
  }, []);

  useBackHandler(stack.length > 0, back);

  const value = useMemo(() => ({ tab, stack, dir, visited, tabParams, goTab, push, back }),
    [tab, stack, dir, visited, tabParams, goTab, push, back]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
