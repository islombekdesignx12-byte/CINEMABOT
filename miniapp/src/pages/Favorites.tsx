import * as API from '../api';
import type { Movie } from '../api';
import { Grid, StateView } from '../components/ui';
import { useApp } from '../hooks/useApp';
import { useInfinite } from '../hooks/useInfinite';

export function Favorites({ onOpen, onCatalog }: { onOpen: (m: Movie) => void; onCatalog: () => void }) {
  const { t, epoch } = useApp();
  const list = useInfinite(`fav|${epoch}`, (page, signal) => API.getFavorites(page, signal));
  return (
    <div className="pb-6">
      <header className="px-4 pb-4" style={{ paddingTop: 'calc(var(--sat) + 14px)' }}>
        <h1 className="silver-text text-[26px] font-extrabold tracking-tight">{t('favorites.title')}</h1>
        {list.loaded && list.total > 0 && <div className="mt-0.5 text-[12.5px] text-mute">{list.total} {t('common.movies')}</div>}
      </header>
      {list.error && !list.items.length ? <StateView icon="wifi" tone="error" title={t('err.title')} desc={t('err.network')} action={t('common.retry')} onAction={list.retry} />
        : list.loaded && !list.items.length ? <StateView icon="film" title={t('favorites.empty.title')} desc={t('favorites.empty.desc')} action={t('favorites.empty.cta')} onAction={onCatalog} />
        : <Grid movies={list.items} onOpen={onOpen} loading={list.loading} sentinel={list.sentinelRef} />}
    </div>
  );
}
