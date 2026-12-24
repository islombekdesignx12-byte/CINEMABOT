import { motion } from 'framer-motion';
import { useState } from 'react';
import * as API from '../api';
import type { Movie, SortKey } from '../api';
import { Chip, Grid, Icon, Sheet, StateView, Pressable } from '../components/ui';
import { useApp } from '../hooks/useApp';
import { useInfinite } from '../hooks/useInfinite';

export interface Filters { genre?: string; country?: string; year?: number; sort: SortKey; trending: boolean }
export const DEFAULT_FILTERS: Filters = { sort: 'new', trending: false };
const SORTS: SortKey[] = ['new', 'rating', 'popular', 'year', 'title'];

export function Catalog({ filters, setFilters, onOpen }: { filters: Filters; setFilters: (f: Filters) => void; onOpen: (m: Movie) => void }) {
  const { t, genres, countries, years, genreLabel, countryLabel, epoch } = useApp();
  const [sheet, setSheet] = useState(false);
  const [draft, setDraft] = useState(filters);
  const key = JSON.stringify([filters, epoch]);
  const list = useInfinite(key, (page, signal) => API.getMovies({ page, page_size: 20, genre: filters.genre, country: filters.country, year: filters.year, sort: filters.sort, trending: filters.trending }, signal));
  const active = [filters.country, filters.year, filters.trending || undefined, filters.sort !== 'new' || undefined].filter(Boolean).length;
  const shownGenres = genres.filter((g) => g.count > 0);

  return (
    <div className="pb-6">
      <header className="px-4 pb-3" style={{ paddingTop: 'calc(var(--sat) + 14px)' }}>
        <div className="flex items-center justify-between">
          <h1 className="silver-text text-[26px] font-extrabold tracking-tight">{t('catalog.title')}</h1>
          <motion.button whileTap={{ scale: 0.92 }} onClick={() => { setDraft(filters); setSheet(true); }} className="relative grid h-11 w-11 place-items-center rounded-2xl border border-line bg-surface" aria-label="filters">
            <Icon name="filter" />{active > 0 && <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-neon text-[11px] font-extrabold text-black">{active}</span>}
          </motion.button>
        </div>
        {list.loaded && <div className="mt-0.5 text-[12.5px] text-mute">{list.total} {t('common.movies')}</div>}
      </header>
      <div className="no-bar mb-4 flex gap-2 overflow-x-auto px-4">
        <Chip active={!filters.genre} onClick={() => setFilters({ ...filters, genre: undefined })}>{t('common.all')}</Chip>
        {shownGenres.map((g) => <Chip key={g.key} active={filters.genre === g.key} onClick={() => setFilters({ ...filters, genre: filters.genre === g.key ? undefined : g.key })}>{genreLabel(g.key)}</Chip>)}
      </div>

      {list.error && !list.items.length ? <StateView icon="wifi" tone="error" title={t('err.title')} desc={list.error.code === 'network' ? t('err.network') : t('err.generic')} action={t('common.retry')} onAction={list.retry} />
        : list.loaded && !list.items.length ? <StateView icon="film" title={t('catalog.empty.title')} desc={t('catalog.empty.desc')} action={active || filters.genre ? t('common.reset') : undefined} onAction={() => setFilters(DEFAULT_FILTERS)} />
        : <Grid movies={list.items} onOpen={onOpen} loading={list.loading} sentinel={list.sentinelRef} />}
      {list.error && list.items.length > 0 && <div className="flex justify-center py-4"><Pressable onClick={list.retry} className="btn-ghost rounded-full px-5 py-2 text-sm">{t('common.retry')}</Pressable></div>}

      <Sheet open={sheet} onClose={() => setSheet(false)} title={t('catalog.title')}>
        <Block label={t('catalog.sort')}><div className="flex flex-wrap gap-2">{SORTS.map((s) => <Chip key={s} active={draft.sort === s} onClick={() => setDraft({ ...draft, sort: s })}>{t(`sort.${s}` as const)}</Chip>)}</div></Block>
        <Block label={t('catalog.trending')}><Chip active={draft.trending} onClick={() => setDraft({ ...draft, trending: !draft.trending })}>🔥 {t('catalog.trending')}</Chip></Block>
        <Block label={t('catalog.year')}><div className="flex flex-wrap gap-2"><Chip active={!draft.year} onClick={() => setDraft({ ...draft, year: undefined })}>{t('catalog.any')}</Chip>{years.map((y) => <Chip key={y} active={draft.year === y} onClick={() => setDraft({ ...draft, year: y })}>{y}</Chip>)}</div></Block>
        <Block label={t('catalog.country')}><div className="flex flex-wrap gap-2"><Chip active={!draft.country} onClick={() => setDraft({ ...draft, country: undefined })}>{t('catalog.any')}</Chip>{countries.filter((c) => c.count > 0).map((c) => <Chip key={c.key} active={draft.country === c.key} onClick={() => setDraft({ ...draft, country: c.key })}>{countryLabel(c.key)}</Chip>)}</div></Block>
        <div className="sticky bottom-0 -mx-5 mt-2 flex gap-3 bg-gradient-to-t from-[#101114] via-[#101114] to-transparent px-5 pb-1 pt-4">
          <Pressable onClick={() => setDraft({ ...DEFAULT_FILTERS, genre: filters.genre })} className="btn-ghost flex-1 rounded-2xl py-3.5 text-[15px] font-semibold">{t('common.reset')}</Pressable>
          <Pressable onClick={() => { setFilters(draft); setSheet(false); }} className="btn-neon flex-[1.6] rounded-2xl py-3.5 text-[15px]">{t('common.apply')}</Pressable>
        </div>
      </Sheet>
    </div>
  );
}

function Block({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="mb-5"><div className="mb-2 text-[12px] font-bold uppercase tracking-[.14em] text-mute">{label}</div>{children}</div>;
}
