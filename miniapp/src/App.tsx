import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import type { Movie } from './api';
import { BottomNav, type Tab } from './components/BottomNav';
import { Player } from './components/Player';
import { Icon, StateView, Toasts, Pressable } from './components/ui';
import { AppProvider, useApp } from './hooks/useApp';
import { useBackHandler } from './lib/back';
import { Catalog, DEFAULT_FILTERS, type Filters } from './pages/Catalog';
import { Details } from './pages/Details';
import { Favorites } from './pages/Favorites';
import { Gate } from './pages/Gate';
import { Home } from './pages/Home';
import { Intro } from './pages/Intro';
import { Profile } from './pages/Profile';
import { SearchPage } from './pages/Search';
import { initTelegram } from './lib/tg';
import { Snowfall } from './components/Snowfall';

type Overlay = { t: 'search' } | { t: 'movie'; code: number; movie?: Movie } | { t: 'player'; movie: Movie };

function Shell() {
  const { t, gate, fatal, online, reload } = useApp();
  const [tab, setTab] = useState<Tab>('home');
  const [stack, setStack] = useState<Overlay[]>([]);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);

  const push = useCallback((o: Overlay) => setStack((s) => [...s, o]), []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  useBackHandler(stack.length > 0, pop);
  const open = useCallback((m: Movie) => push({ t: 'movie', code: m.code, movie: m }), [push]);
  const goTab = (x: Tab) => { setStack([]); setTab(x); };

  if (fatal) {
    const k = fatal.code === 'blocked' ? 'blocked' : fatal.code === 'init_data_expired' ? 'expired' : 'auth';
    return <div className="grid h-full place-items-center"><StateView icon="lock" tone="error" title={t(`fatal.${k}.title` as const)} desc={t(`fatal.${k}.desc` as const)} /></div>;
  }
  if (gate) return <Gate />;

  const top = stack[stack.length - 1];
  return (
    <>
      <AnimatePresence>{!online && <motion.div initial={{ y: -60 }} animate={{ y: 0 }} exit={{ y: -60 }} className="fixed inset-x-3 z-[65] flex items-center gap-3 rounded-2xl border border-red-500/30 bg-[#1a0b0e] px-4 py-3" style={{ top: 'calc(var(--sat) + 8px)' }}><Icon name="wifi" className="text-red-400" /><div className="flex-1"><div className="text-[13px] font-bold">{t('offline.title')}</div><div className="text-[11.5px] text-mute">{t('offline.desc')}</div></div><Pressable onClick={reload} className="rounded-full bg-white/10 px-3 py-1.5 text-xs">{t('common.retry')}</Pressable></motion.div>}</AnimatePresence>
      <main className="scroll-y h-full" style={{ paddingBottom: 'calc(var(--sab) + 72px)' }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            {tab === 'home' && <Home onOpen={open} onSearch={() => push({ t: 'search' })} onGenre={(g) => { setFilters({ ...DEFAULT_FILTERS, genre: g }); setTab('catalog'); }} />}
            {tab === 'catalog' && <Catalog filters={filters} setFilters={setFilters} onOpen={open} />}
            {tab === 'favorites' && <Favorites onOpen={open} onCatalog={() => goTab('catalog')} />}
            {tab === 'profile' && <Profile />}
          </motion.div>
        </AnimatePresence>
      </main>
      <BottomNav tab={tab} onChange={goTab} />
      <AnimatePresence>
        {stack.map((o, i) => o.t === 'search'
          ? <SearchPage key={`s${i}`} onClose={pop} onOpen={open} />
          : o.t === 'movie'
            ? <Details key={`m${i}`} code={o.code} initial={o.movie} onClose={pop} onPlay={(m) => push({ t: 'player', movie: m })} />
            : <Player key={`p${i}`} movie={o.movie} onClose={pop} />)}
      </AnimatePresence>
      {top === undefined && null}
    </>
  );
}

export default function App() {
  const [intro, setIntro] = useState(true);
  useEffect(() => initTelegram(), []);
  return (
    <AppProvider>
      <Shell />
      <Toasts />
      <Snowfall />
      <AnimatePresence>{intro && <Intro onDone={() => setIntro(false)} />}</AnimatePresence>
    </AppProvider>
  );
}
