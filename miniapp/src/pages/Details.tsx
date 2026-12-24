import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import * as API from '../api';
import type { Movie } from '../api';
import { Heart, Icon, Poster, Pressable, Spinner } from '../components/ui';
import { useApp } from '../hooks/useApp';
import { useTelegramSend } from '../hooks/useTelegramSend';
import { fmtCount, fmtRating } from '../lib/format';

export function Details({ initial, code, onClose, onPlay }: { initial?: Movie; code: number; onClose: () => void; onPlay: (m: Movie) => void }) {
  const { t, genreLabel, countryLabel, isFav, likesOf, toggleFav } = useApp();
  const [movie, setMovie] = useState<Movie | undefined>(initial);
  const [missing, setMissing] = useState(false);
  const [sending, setSending] = useState(false);
  const send = useTelegramSend();

  useEffect(() => {
    const c = new AbortController();
    API.getMovie(code, c.signal).then(setMovie).catch((e) => { if (e instanceof API.ApiError && e.status === 404) setMissing(true); });
    return () => c.abort();
  }, [code]);

  const rating = fmtRating(movie?.rating);
  return (
    <motion.div className="fixed inset-0 z-30 bg-bg" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
      <div className="scroll-y h-full pb-32">
        {movie && <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[420px] overflow-hidden"><div className="absolute inset-0 scale-125 opacity-50 blur-3xl"><Poster movie={movie} className="h-full w-full" /></div><div className="absolute inset-0 bg-gradient-to-b from-transparent via-bg/70 to-bg" /></div>}
        <button onClick={onClose} aria-label={t('common.back')} className="glass fixed left-3 z-40 grid h-10 w-10 place-items-center rounded-full" style={{ top: 'calc(var(--sat) + 10px)' }}><Icon name="back" /></button>
        {missing && <div className="pt-40 text-center text-mute">404</div>}
        {!movie && !missing && <div className="grid h-[60dvh] place-items-center"><Spinner size={34} /></div>}
        {movie && (
          <div className="relative px-5" style={{ paddingTop: 'calc(var(--sat) + 64px)' }}>
            <motion.div initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.08, duration: 0.45 }} className="mx-auto w-[58%] max-w-[260px] overflow-hidden rounded-3xl shadow-[0_24px_60px_rgba(0,0,0,.7),0_0_40px_rgba(0,183,255,.14)]">
              <Poster movie={movie} big className="rounded-3xl" />
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }} className="mt-6 text-center">
              <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">{movie.title}</h1>
              <div className="mt-1.5 text-[13px] text-mute">{[movie.year, genreLabel(movie.genre), countryLabel(movie.country)].filter(Boolean).join(' · ')}</div>
            </motion.div>
            <div className="mt-5 grid grid-cols-4 gap-2.5">
              {[[t('movie.rating'), rating ?? '—', true], [t('movie.year'), movie.year ?? '—'], [t('movie.code'), `#${movie.code}`], [t('movie.likes'), fmtCount(likesOf(movie))]].map(([l, v, hl], i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.05 }} className="rounded-2xl border border-line bg-surface px-1 py-3 text-center">
                  <div className={hl ? 'text-[17px] font-extrabold text-neon' : 'text-[17px] font-extrabold'}>{v as string}</div>
                  <div className="mt-0.5 text-[10.5px] text-mute">{l as string}</div>
                </motion.div>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5 text-[13px]">
              <Info label={t('movie.genre')} value={genreLabel(movie.genre)} />
              <Info label={t('movie.country')} value={countryLabel(movie.country)} />
            </div>
            <div className="mt-6">
              <div className="mb-1.5 text-[12px] font-bold uppercase tracking-[.14em] text-mute">{t('movie.about')}</div>
              <p className="text-[14.5px] leading-relaxed text-silver/90">{movie.description?.trim() || t('movie.nodesc')}</p>
            </div>
          </div>
        )}
      </div>
      {movie && (
        <div className="glass fixed inset-x-0 bottom-0 z-40 border-t border-line px-4 pt-3" style={{ paddingBottom: 'calc(var(--sab) + 12px)' }}>
          <div className="mx-auto flex max-w-[560px] items-center gap-2.5">
            <div className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl border border-line bg-surface"><Heart active={isFav(movie)} size={26} onClick={() => { void toggleFav(movie).then(() => undefined); }} /></div>
            <Pressable onClick={() => onPlay(movie)} className="btn-neon h-[52px] min-w-0 flex-1 rounded-2xl px-3 text-[14px]"><Icon name="play" size={16} /><span className="line-clamp-2 text-center leading-tight">{t('movie.watchApp')}</span></Pressable>
            <Pressable disabled={sending} onClick={() => { setSending(true); void send(movie).finally(() => setSending(false)); }} className="btn-ghost h-[52px] min-w-0 flex-1 rounded-2xl px-3 text-[14px] font-semibold">{sending ? <Spinner size={18} /> : <Icon name="send" size={16} />}<span className="line-clamp-2 text-center leading-tight">{t('movie.watchTg')}</span></Pressable>
          </div>
        </div>
      )}
    </motion.div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-line bg-surface px-4 py-2.5"><div className="text-[10.5px] text-mute">{label}</div><div className="mt-0.5 line-clamp-1 font-semibold">{value || '—'}</div></div>;
}
