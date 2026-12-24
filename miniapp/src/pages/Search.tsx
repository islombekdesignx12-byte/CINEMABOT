import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import * as API from '../api';
import type { Movie } from '../api';
import { Grid, Icon, StateView } from '../components/ui';
import { useApp } from '../hooks/useApp';
import { useDebounce } from '../hooks/useDebounce';
import { useInfinite } from '../hooks/useInfinite';

export function SearchPage({ onClose, onOpen }: { onClose: () => void; onOpen: (m: Movie) => void }) {
  const { t, epoch } = useApp();
  const [q, setQ] = useState('');
  const dq = useDebounce(q.trim(), 300);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { const id = window.setTimeout(() => ref.current?.focus(), 250); return () => window.clearTimeout(id); }, []);
  const list = useInfinite(`${dq}|${epoch}`, (page, signal) => API.searchMovies(dq, page, signal), dq.length > 0);
  const typing = q.trim() !== dq;

  return (
    <motion.div className="fixed inset-0 z-30 flex flex-col bg-bg" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ type: 'spring', stiffness: 380, damping: 36 }}>
      <div className="flex items-center gap-2.5 px-4 pb-3" style={{ paddingTop: 'calc(var(--sat) + 12px)' }}>
        <button onClick={onClose} aria-label={t('common.back')} className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-line bg-surface"><Icon name="back" /></button>
        <div className="flex h-11 flex-1 items-center gap-2.5 rounded-2xl border border-neon/40 bg-surface px-3.5 neon-ring">
          <Icon name="search" size={18} className="text-neon" />
          <input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search.placeholder')} enterKeyHint="search" maxLength={80} className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-mute" />
          {q && <button onClick={() => { setQ(''); ref.current?.focus(); }} aria-label={t('common.reset')} className="text-mute"><Icon name="close" size={17} /></button>}
        </div>
      </div>
      <div className="scroll-y flex-1 pb-8">
        {!dq && !typing && <StateView icon="search" title={t('search.start.title')} desc={t('search.start.desc')} />}
        {dq && list.loaded && list.items.length > 0 && <div className="mb-3 px-4 text-[12.5px] text-mute">{t('search.found', { n: list.total })}</div>}
        {dq && list.error && !list.items.length ? <StateView icon="wifi" tone="error" title={t('err.title')} desc={t('err.network')} action={t('common.retry')} onAction={list.retry} />
          : dq && list.loaded && !list.items.length ? <StateView icon="search" title={t('search.none.title')} desc={t('search.none.desc', { q: dq })} />
          : dq ? <Grid movies={list.items} onOpen={onOpen} loading={list.loading} sentinel={list.sentinelRef} /> : null}
      </div>
    </motion.div>
  );
}
