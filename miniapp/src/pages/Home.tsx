import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import * as API from '../api';
import type { HomeData, Movie } from '../api';
import { Logo } from '../components/Logo';
import { CardSkeleton, Chip, Icon, MovieCard, Poster, Rating, SectionTitle, StateView, Heart } from '../components/ui';
import { useApp } from '../hooks/useApp';
import { tgUser } from '../lib/tg';

export function Home({ onOpen, onSearch, onGenre }: { onOpen: (m: Movie) => void; onSearch: () => void; onGenre: (g: string) => void }) {
  const { me, t, epoch, genreLabel, isFav, toggleFav } = useApp();
  const [data, setData] = useState<HomeData | null>(null);
  const [err, setErr] = useState<API.ApiError | null>(null);
  const [n, setN] = useState(0);

  useEffect(() => {
    const c = new AbortController();
    setErr(null);
    API.getHome(c.signal).then(setData).catch((e) => { if (!API.isAbort(e)) setErr(e); });
    return () => c.abort();
  }, [epoch, n]);

  const name = me?.first_name || tgUser()?.first_name || t('greet.guest');
  const empty = data && !data.featured.length && !data.latest.length;

  return (
    <div className="pb-6">
      <header className="flex items-center gap-3 px-4 pb-3" style={{ paddingTop: 'calc(var(--sat) + 14px)' }}>
        <Logo size={44} />
        <div className="min-w-0 flex-1">
          <div className="silver-text text-[17px] font-extrabold leading-tight">{t('greet.hello', { name })}</div>
          <div className="text-[12.5px] text-mute">{t('greet.sub')}</div>
        </div>
      </header>

      <motion.button whileTap={{ scale: 0.98 }} onClick={onSearch} className="mx-4 mb-5 flex w-[calc(100%-32px)] items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 text-left text-[14px] text-mute">
        <Icon name="search" size={19} className="text-neon" />{t('search.placeholder')}
      </motion.button>

      {err && !data && <StateView icon="wifi" tone="error" title={t('err.title')} desc={err.code === 'network' ? t('err.network') : t('err.generic')} action={t('common.retry')} onAction={() => setN((x) => x + 1)} />}
      {!data && !err && <HomeSkeleton />}
      {empty && <StateView icon="film" title={t('home.empty.title')} desc={t('home.empty.desc')} />}

      {data && !empty && (
        <>
          {data.featured.length > 0 && (
            <section className="mb-7">
              <SectionTitle>{t('home.featured')}</SectionTitle>
              <div className="no-bar flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-1">
                {data.featured.map((m, i) => (
                  <motion.div key={m.code} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }} whileTap={{ scale: 0.98 }} onClick={() => onOpen(m)}
                    className="relative w-[84%] max-w-[360px] shrink-0 snap-center overflow-hidden rounded-3xl border border-line bg-surface">
                    <div className="flex gap-4 p-3.5">
                      <Poster movie={m} className="w-[38%] shrink-0 rounded-2xl" />
                      <div className="flex min-w-0 flex-1 flex-col py-1">
                        <Rating value={m.rating} className="self-start !bg-white/10" />
                        <div className="mt-2 line-clamp-3 text-[19px] font-extrabold leading-tight">{m.title}</div>
                        <div className="mt-1 text-[12.5px] text-mute">{[m.year, genreLabel(m.genre)].filter(Boolean).join(' · ')}</div>
                        <p className="mt-2 line-clamp-3 text-[12px] leading-snug text-silver/70">{m.description}</p>
                        <div className="mt-auto flex items-center gap-2 pt-3">
                          <span className="btn-neon inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px]"><Icon name="play" size={12} />{t('common.watch')}</span>
                          <Heart active={isFav(m)} onClick={() => void toggleFav(m)} size={22} />
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </section>
          )}

          {data.genres.length > 0 && (
            <section className="mb-7">
              <SectionTitle>{t('home.genres')}</SectionTitle>
              <div className="no-bar flex gap-2 overflow-x-auto px-4">{data.genres.map((g) => <Chip key={g.key} onClick={() => onGenre(g.key)}>{genreLabel(g.key)} <span className="text-mute">{g.count}</span></Chip>)}</div>
            </section>
          )}
          <Row title={t('home.trending')} items={data.trending} onOpen={onOpen} />
          <Row title={t('home.latest')} items={data.latest} onOpen={onOpen} />
          <Row title={t('home.popular')} items={data.popular} onOpen={onOpen} />
        </>
      )}
    </div>
  );
}

function Row({ title, items, onOpen }: { title: string; items: Movie[]; onOpen: (m: Movie) => void }) {
  if (!items.length) return null;
  return (
    <section className="mb-7">
      <SectionTitle>{title}</SectionTitle>
      <div className="no-bar flex gap-3.5 overflow-x-auto px-4 pb-1">
        {items.map((m, i) => (
          <motion.div key={m.code} className="w-[132px] shrink-0" initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 40px 0px 0px' }} transition={{ delay: Math.min(i, 5) * 0.04 }}>
            <MovieCard movie={m} onOpen={onOpen} />
          </motion.div>
        ))}
      </div>
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div>
      <div className="mx-4 mb-7 h-[212px] skeleton rounded-3xl" />
      <div className="mb-3 ml-4 h-5 w-32 skeleton rounded" />
      <div className="flex gap-3.5 overflow-hidden px-4">{[0, 1, 2, 3].map((i) => <CardSkeleton key={i} className="w-[132px] shrink-0" />)}</div>
    </div>
  );
}
