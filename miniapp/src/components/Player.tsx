import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as API from '../api';
import type { Movie, StreamInfo } from '../api';
import { useApp } from '../hooks/useApp';
import { fmtSize, fmtTime } from '../lib/format';
import { haptic } from '../lib/tg';
import { Icon, Pressable, Spinner, StateView } from './ui';
import { useTelegramSend } from '../hooks/useTelegramSend';

/** REAL player: streams from /api/movies/{code}/stream (Range-capable). No fake demo. */
export function Player({ movie, onClose }: { movie: Movie; onClose: () => void }) {
  const { t } = useApp();
  const [info, setInfo] = useState<StreamInfo | null>(null);
  const [infoErr, setInfoErr] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const send = useTelegramSend();

  useEffect(() => {
    const c = new AbortController();
    setInfo(null); setInfoErr(false);
    API.getStreamInfo(movie.code, c.signal).then(setInfo).catch((e) => { if (!API.isAbort(e)) setInfoErr(true); });
    return () => c.abort();
  }, [movie.code, attempt]);

  const fallback = (title: string, desc: string) => (
    <div className="flex h-full flex-col items-center justify-center">
      <StateView icon="film" tone="error" title={title} desc={desc} />
      <div className="flex flex-col gap-2.5 px-6">
        <Pressable onClick={() => void send(movie)} className="btn-neon rounded-full px-7 py-3 text-[15px]"><Icon name="send" size={17} />{t('movie.watchTg')}</Pressable>
        {infoErr && <Pressable onClick={() => setAttempt((a) => a + 1)} className="btn-ghost rounded-full px-7 py-3 text-[15px]">{t('common.retry')}</Pressable>}
      </div>
    </div>
  );

  let body;
  if (infoErr) body = fallback(t('err.title'), t('err.network'));
  else if (!info) body = <div className="grid h-full place-items-center"><div className="flex flex-col items-center gap-3 text-mute"><Spinner size={34} /><span className="text-sm">{t('player.preparing')}</span></div></div>;
  else if (!info.streamable) body = info.reason === 'too_big' ? fallback(t('player.tooBigTitle'), t('player.tooBigDesc')) : fallback(t('player.unavailTitle'), t('player.unavailDesc'));
  else body = <VideoSurface key={info.url} info={info} movie={movie} fallback={fallback} />;

  return (
    <motion.div className="fixed inset-0 z-40 bg-black" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }} transition={{ type: 'spring', stiffness: 360, damping: 36 }}>
      <button onClick={onClose} aria-label={t('common.back')} className="glass absolute left-3 z-50 grid h-10 w-10 place-items-center rounded-full" style={{ top: 'calc(var(--sat) + 10px)' }}><Icon name="back" /></button>
      {body}
    </motion.div>
  );
}

function VideoSurface({ info, movie, fallback }: { info: Extract<StreamInfo, { streamable: true }>; movie: Movie; fallback: (t: string, d: string) => JSX.Element }) {
  const { t } = useApp();
  const wrap = useRef<HTMLDivElement>(null);
  const v = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [buf, setBuf] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [muted, setMuted] = useState(false);
  const [vol, setVol] = useState(1);
  const [ui, setUi] = useState(true);
  const [seeking, setSeeking] = useState(false);
  const hideT = useRef<number>();

  const poke = useCallback(() => {
    setUi(true);
    window.clearTimeout(hideT.current);
    hideT.current = window.setTimeout(() => { if (v.current && !v.current.paused) setUi(false); }, 2800);
  }, []);
  useEffect(() => () => window.clearTimeout(hideT.current), []);

  const toggle = () => { const el = v.current; if (!el) return; haptic.tap(); if (el.paused) void el.play().catch(() => setError(true)); else el.pause(); poke(); };
  const fs = () => {
    const el = v.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!el) return;
    const doc = document as Document & { webkitFullscreenElement?: Element };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) { void document.exitFullscreen?.(); return; }
    if (wrap.current?.requestFullscreen) void wrap.current.requestFullscreen().catch(() => el.webkitEnterFullscreen?.());
    else el.webkitEnterFullscreen?.(); // iOS Safari
  };
  const pct = dur ? (cur / dur) * 100 : 0;

  if (error) return fallback(t('player.errorTitle'), t('player.errorDesc'));
  return (
    <div ref={wrap} className="relative flex h-full w-full items-center justify-center bg-black" onPointerMove={poke} onClick={(e) => { if (e.target === e.currentTarget || (e.target as HTMLElement).tagName === 'VIDEO') { ui && playing ? setUi(false) : poke(); } }}>
      <video ref={v} src={info.url} playsInline preload="metadata" className="max-h-full w-full" onClick={() => poke()}
        onLoadedMetadata={(e) => { setDur(e.currentTarget.duration || 0); setLoading(false); }}
        onTimeUpdate={(e) => { if (!seeking) setCur(e.currentTarget.currentTime); const b = e.currentTarget.buffered; if (b.length) setBuf(b.end(b.length - 1)); }}
        onPlay={() => { setPlaying(true); poke(); }} onPause={() => { setPlaying(false); setUi(true); }}
        onWaiting={() => setLoading(true)} onPlaying={() => setLoading(false)} onCanPlay={() => setLoading(false)} onError={() => setError(true)}
        onVolumeChange={(e) => { setMuted(e.currentTarget.muted); setVol(e.currentTarget.volume); }} />
      <AnimatePresence>{loading && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-0 grid place-items-center"><div className="flex flex-col items-center gap-2 rounded-2xl bg-black/50 px-5 py-4 backdrop-blur"><Spinner size={32} /><span className="text-xs text-silver">{t('player.buffering')}</span></div></motion.div>}</AnimatePresence>
      <AnimatePresence>
        {!playing && !loading && <motion.button key="big" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} onClick={toggle} aria-label={t('player.play')} className="absolute grid h-[76px] w-[76px] place-items-center rounded-full bg-neon/90 text-black shadow-glow"><Icon name="play" size={34} /></motion.button>}
      </AnimatePresence>
      <AnimatePresence>
        {ui && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-x-0 bottom-0 px-4 pt-16" style={{ paddingBottom: 'calc(var(--sab) + 14px)', background: 'linear-gradient(to top, rgba(0,0,0,.88), transparent)' }} onClick={(e) => e.stopPropagation()}>
            <div className="mb-1 line-clamp-1 text-[14px] font-bold">{movie.title}{info.size ? <span className="ml-2 text-[11px] font-normal text-mute">{fmtSize(info.size)}</span> : null}</div>
            <div className="relative">
              <div className="pointer-events-none absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded bg-white/25" style={{ width: dur ? `${(buf / dur) * 100}%` : 0 }} />
              <input type="range" className="range relative" min={0} max={dur || 1} step={0.1} value={cur} style={{ ['--p' as string]: `${pct}%` }} aria-label="seek"
                onPointerDown={() => setSeeking(true)} onChange={(e) => setCur(Number(e.target.value))}
                onPointerUp={(e) => { setSeeking(false); if (v.current) v.current.currentTime = Number((e.target as HTMLInputElement).value); }}
                onKeyUp={(e) => { if (v.current) v.current.currentTime = Number((e.target as HTMLInputElement).value); }} />
            </div>
            <div className="flex items-center gap-3">
              <button onClick={toggle} aria-label={playing ? t('player.pause') : t('player.play')} className="grid h-10 w-10 place-items-center rounded-full bg-white/10"><Icon name={playing ? 'pause' : 'play'} size={20} /></button>
              <span className="text-[12px] tabular-nums text-silver">{fmtTime(cur)} / {fmtTime(dur)}</span>
              <div className="ml-auto flex items-center gap-2">
                <button onClick={() => { if (v.current) v.current.muted = !v.current.muted; }} aria-label={t('player.mute')} className="grid h-9 w-9 place-items-center rounded-full bg-white/10"><Icon name={muted || vol === 0 ? 'mute' : 'volume'} size={18} /></button>
                <input type="range" className="range hidden w-20 sm:block" min={0} max={1} step={0.05} value={muted ? 0 : vol} style={{ ['--p' as string]: `${(muted ? 0 : vol) * 100}%` }} aria-label="volume"
                  onChange={(e) => { if (v.current) { v.current.muted = false; v.current.volume = Number(e.target.value); } }} />
                <button onClick={fs} aria-label={t('player.fullscreen')} className="grid h-9 w-9 place-items-center rounded-full bg-white/10"><Icon name="full" size={18} /></button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
