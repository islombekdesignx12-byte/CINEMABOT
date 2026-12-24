import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import clsx from 'clsx';
import { useEffect, useState, type ReactNode } from 'react';
import type { Movie } from '../api';
import { fmtRating } from '../lib/format';
import { accentFor, hash, rng } from '../lib/poster';
import { haptic } from '../lib/tg';
import { useBackHandler } from '../lib/back';
import { useApp } from '../hooks/useApp';

export const spring = { type: 'spring', stiffness: 420, damping: 32, mass: 0.8 } as const;

export function Icon({ name, size = 22, className }: { name: string; size?: number; className?: string }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, className };
  switch (name) {
    case 'search': return <svg {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>;
    case 'star': return <svg {...p} fill="currentColor" stroke="none"><path d="m12 2.8 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8 6.6 19.7l1-6.1L3.2 9.3l6.1-.9z" /></svg>;
    case 'play': return <svg {...p} fill="currentColor" stroke="none"><path d="M8 5.2v13.6a1 1 0 0 0 1.5.9l11-6.8a1 1 0 0 0 0-1.8l-11-6.8A1 1 0 0 0 8 5.2z" /></svg>;
    case 'pause': return <svg {...p} fill="currentColor" stroke="none"><rect x="6" y="5" width="4.2" height="14" rx="1.2" /><rect x="13.8" y="5" width="4.2" height="14" rx="1.2" /></svg>;
    case 'send': return <svg {...p}><path d="m21 3-9.5 18-2.3-7.7L1.5 11z" /><path d="m21 3-11.8 10.3" /></svg>;
    case 'back': return <svg {...p}><path d="m15 5-7 7 7 7" /></svg>;
    case 'close': return <svg {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>;
    case 'filter': return <svg {...p}><path d="M4 6h16M7 12h10M10 18h4" /></svg>;
    case 'volume': return <svg {...p}><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /></svg>;
    case 'mute': return <svg {...p}><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" /><path d="m16 9.5 5 5M21 9.5l-5 5" /></svg>;
    case 'full': return <svg {...p}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>;
    case 'alert': return <svg {...p}><path d="M12 3 2.5 20h19z" /><path d="M12 10v4.5M12 17.5v.1" /></svg>;
    case 'wifi': return <svg {...p}><path d="M2.5 9a15 15 0 0 1 19 0M5.5 12.5a10.5 10.5 0 0 1 13 0M8.8 16a6 6 0 0 1 6.4 0" /><path d="M12 19.5v.1" /></svg>;
    case 'film': return <svg {...p}><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M7 4v16M17 4v16M3 9h4M17 9h4M3 15h4M17 15h4" /></svg>;
    case 'lock': return <svg {...p}><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>;
    case 'shield': return <svg {...p}><path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z" /><path d="m9 12 2.2 2.2L15.5 10" /></svg>;
    case 'chevron': return <svg {...p}><path d="m9 5 7 7-7 7" /></svg>;
    case 'check': return <svg {...p}><path d="m5 12.5 4.5 4.5L19 7" /></svg>;
    default: return null;
  }
}

/* ------------------------------------------------------------------ Poster */
export function Poster({ movie, className, big = false }: { movie: Movie; className?: string; big?: boolean }) {
  const [broken, setBroken] = useState(false);
  const accent = accentFor(movie.genre, movie.code);
  const r = rng(hash(`${movie.code}:${movie.title}`));
  const a = Math.floor(r() * 360), x1 = 15 + r() * 70, y1 = 10 + r() * 40, x2 = 10 + r() * 80, y2 = 60 + r() * 35;
  const showImg = !!movie.poster_url && !broken;
  return (
    <div className={clsx('relative overflow-hidden bg-surface', className)} style={{ aspectRatio: '2 / 3' }}>
      {showImg ? (
        <img src={movie.poster_url!} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setBroken(true)} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0" aria-hidden
          style={{ background: `radial-gradient(circle at ${x1}% ${y1}%, ${accent}66 0, transparent 55%), radial-gradient(circle at ${x2}% ${y2}%, ${accent}33 0, transparent 60%), linear-gradient(${a}deg, #0b0c0f 0%, #14161b 55%, #07080a 100%)` }}>
          <div className="absolute inset-0 opacity-[.07]" style={{ backgroundImage: 'repeating-linear-gradient(135deg, #fff 0 1px, transparent 1px 9px)' }} />
          <div className="absolute inset-x-0 bottom-0 flex h-[64%] flex-col justify-end p-[9%]" style={{ background: 'linear-gradient(to top, rgba(5,5,5,.92), transparent)' }}>
            <div className={clsx('silver-text font-extrabold leading-[1.02] tracking-tight line-clamp-4 break-words', big ? 'text-[34px]' : 'text-[15px]')}>{movie.title}</div>
            <div className="mt-[6%] h-[2px] w-[28%] rounded-full" style={{ background: accent, boxShadow: `0 0 10px ${accent}` }} />
            {movie.year ? <div className={clsx('mt-[5%] font-semibold tracking-[.18em] text-silver/70', big ? 'text-[13px]' : 'text-[10px]')}>{movie.year}</div> : null}
          </div>
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-white/10" />
    </div>
  );
}

export function Rating({ value, className }: { value: number | null; className?: string }) {
  const r = fmtRating(value);
  if (!r) return null;
  return <span className={clsx('inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-[3px] text-[11px] font-bold text-white backdrop-blur', className)}><Icon name="star" size={11} className="text-neon" />{r}</span>;
}

/* ------------------------------------------------------------------- Heart */
export function Heart({ active, onClick, size = 22, className }: { active: boolean; onClick: () => void; size?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.button aria-pressed={active} aria-label="favorite" whileTap={{ scale: 0.8 }} onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={clsx('relative grid place-items-center', className)}>
      <AnimatePresence>
        {active && !reduce && [0, 1, 2, 3, 4, 5].map((i) => (
          <motion.span key={i} className="absolute h-1 w-1 rounded-full bg-neon" initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{ x: Math.cos((i / 6) * Math.PI * 2) * 18, y: Math.sin((i / 6) * Math.PI * 2) * 18, opacity: 0, scale: 0.4 }} transition={{ duration: 0.5 }} />
        ))}
      </AnimatePresence>
      <motion.svg width={size} height={size} viewBox="0 0 24 24" animate={active ? { scale: [1, 1.35, 1] } : { scale: 1 }} transition={{ duration: 0.38 }}>
        <path d="M12 20.6 4.1 12.9a5 5 0 0 1 7-7.2l.9.9.9-.9a5 5 0 0 1 7 7.2z" fill={active ? '#00B7FF' : 'none'} stroke={active ? '#00B7FF' : '#c0c0c0'} strokeWidth="1.8" strokeLinejoin="round" style={active ? { filter: 'drop-shadow(0 0 6px rgba(0,183,255,.7))' } : undefined} />
      </motion.svg>
    </motion.button>
  );
}

/* --------------------------------------------------------------- MovieCard */
export function MovieCard({ movie, onOpen, className }: { movie: Movie; onOpen: (m: Movie) => void; className?: string }) {
  const { genreLabel, isFav, toggleFav, t } = useApp();
  return (
    <motion.div whileTap={{ scale: 0.97 }} transition={spring} onClick={() => { haptic.tap(); onOpen(movie); }} role="button" tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen(movie)} className={clsx('group relative cursor-pointer select-none', className)}>
      <div className="relative overflow-hidden rounded-2xl shadow-[0_10px_30px_rgba(0,0,0,.55)]">
        <Poster movie={movie} className="rounded-2xl" />
        <Rating value={movie.rating} className="absolute left-2 top-2" />
        <div className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full bg-black/55 backdrop-blur"><Heart active={isFav(movie)} onClick={() => void toggleFav(movie)} size={18} /></div>
        {movie.is_trending && <span className="absolute left-2 top-10 rounded-full bg-neon px-2 py-[2px] text-[9px] font-extrabold uppercase tracking-wider text-black">HOT</span>}
      </div>
      <div className="mt-2 px-0.5">
        <div className="line-clamp-1 text-[13.5px] font-semibold leading-tight">{movie.title}</div>
        <div className="mt-0.5 line-clamp-1 text-[11.5px] text-mute">{[movie.year, genreLabel(movie.genre)].filter(Boolean).join(' · ')}</div>
        <div className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-neon/40 px-2.5 py-[3px] text-[11px] font-semibold text-neon"><Icon name="play" size={10} />{t('common.watch')}</div>
      </div>
    </motion.div>
  );
}

export function CardSkeleton({ className }: { className?: string }) {
  return <div className={className}><div className="skeleton rounded-2xl" style={{ aspectRatio: '2 / 3' }} /><div className="skeleton mt-2 h-3 w-4/5 rounded" /><div className="skeleton mt-1.5 h-3 w-1/2 rounded" /></div>;
}

export function Grid({ movies, onOpen, loading, sentinel }: { movies: Movie[]; onOpen: (m: Movie) => void; loading?: boolean; sentinel?: (el: Element | null) => void }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-x-3.5 gap-y-5 px-4">
        {movies.map((m, i) => (
          <motion.div key={m.code} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i % 10, 6) * 0.03, duration: 0.28 }}>
            <MovieCard movie={m} onOpen={onOpen} />
          </motion.div>
        ))}
        {loading && [0, 1, 2, 3].map((i) => <CardSkeleton key={`s${i}`} />)}
      </div>
      {sentinel && <div ref={sentinel} className="h-10" />}
    </>
  );
}

/* -------------------------------------------------------------- State views */
export function StateView({ icon, title, desc, action, onAction, tone = 'neutral' }: { icon: string; title: string; desc?: string; action?: string; onAction?: () => void; tone?: 'neutral' | 'error' }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto flex max-w-[300px] flex-col items-center px-6 py-14 text-center">
      <div className={clsx('mb-4 grid h-16 w-16 place-items-center rounded-2xl border', tone === 'error' ? 'border-red-500/30 text-red-400' : 'border-neon/30 text-neon neon-ring')}><Icon name={icon} size={28} /></div>
      <div className="text-[17px] font-bold">{title}</div>
      {desc && <div className="mt-1.5 text-[13.5px] leading-relaxed text-mute">{desc}</div>}
      {action && <Pressable onClick={onAction} className="btn-neon mt-5 rounded-full px-6 py-2.5 text-sm">{action}</Pressable>}
    </motion.div>
  );
}

export function Pressable({ children, onClick, className, disabled, type = 'button' }: { children: ReactNode; onClick?: () => void; className?: string; disabled?: boolean; type?: 'button' }) {
  return <motion.button type={type} disabled={disabled} whileTap={{ scale: 0.95 }} transition={spring} onClick={() => { haptic.tap(); onClick?.(); }} className={clsx('inline-flex items-center justify-center gap-2 disabled:opacity-50', className)}>{children}</motion.button>;
}

export function Spinner({ size = 22 }: { size?: number }) {
  return <svg className="animate-spin-slow" width={size} height={size} viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="rgba(255,255,255,.15)" strokeWidth="2.5" /><path d="M21 12a9 9 0 0 0-9-9" stroke="#00B7FF" strokeWidth="2.5" strokeLinecap="round" /></svg>;
}

/* ---------------------------------------------------------- Sheet + Toasts */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useBackHandler(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.5 }} onDragEnd={(_, i) => i.offset.y > 110 && onClose()}
            className="glass absolute inset-x-0 bottom-0 max-h-[86dvh] overflow-hidden rounded-t-3xl border-t border-line" style={{ paddingBottom: 'calc(var(--sab) + 16px)' }}>
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/25" />
            <div className="flex items-center justify-between px-5 pb-2 pt-3"><div className="text-lg font-bold">{title}</div><button onClick={onClose} aria-label="close" className="grid h-8 w-8 place-items-center rounded-full bg-white/10"><Icon name="close" size={16} /></button></div>
            <div className="scroll-y max-h-[calc(86dvh-90px)] px-5 pb-2">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="pointer-events-none fixed inset-x-0 z-[70] flex flex-col items-center gap-2 px-4" style={{ top: 'calc(var(--sat) + 12px)' }}>
      <AnimatePresence>
        {toasts.map((m) => (
          <motion.div key={m.id} layout initial={{ opacity: 0, y: -20, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -14, scale: 0.96 }} transition={spring}
            onClick={() => dismissToast(m.id)} className="glass pointer-events-auto flex max-w-[420px] items-center gap-3 rounded-2xl border border-line px-4 py-3 shadow-2xl">
            <span className={clsx('grid h-7 w-7 shrink-0 place-items-center rounded-full', m.kind === 'error' ? 'bg-red-500/20 text-red-400' : 'bg-neon/20 text-neon')}><Icon name={m.kind === 'error' ? 'alert' : 'check'} size={15} /></span>
            <div><div className="text-[13.5px] font-semibold leading-tight">{m.text}</div>{m.sub && <div className="mt-0.5 text-[12px] text-mute">{m.sub}</div>}</div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="mb-3 flex items-end justify-between px-4"><h2 className="text-[18px] font-extrabold tracking-tight">{children}</h2>{action}</div>;
}

export function Chip({ active, children, onClick }: { active?: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <motion.button whileTap={{ scale: 0.94 }} onClick={() => { haptic.select(); onClick(); }}
      className={clsx('shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors', active ? 'border-neon bg-neon/15 text-neon neon-ring' : 'border-line bg-white/[.04] text-silver')}>{children}</motion.button>
  );
}

export function useIsMounted() { const [m, setM] = useState(false); useEffect(() => setM(true), []); return m; }
