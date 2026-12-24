import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import { ApiError, getStreamInfo, isAbort, type Movie } from '../api';
import { AlertIcon, BackIcon, FullscreenIcon, PauseIcon, PlayIcon, SendIcon, VolumeIcon } from '../components/Icons';
import { Button, StateView } from '../components/ui';
import { useApp } from '../hooks/useApp';
import { useSendTelegram } from '../hooks/useSendTelegram';
import { useRouter } from '../hooks/useRouter';
import { fmtSize, fmtTime } from '../lib/format';
import { haptic } from '../lib/tg';

type Phase = { k: 'loading' } | { k: 'ready'; url: string; size?: number } | { k: 'blocked'; reason: 'too_big' | 'unavailable' } | { k: 'error' };

export function Player({ code, seed }: { code: number; seed?: Movie }) {
  const { t, epoch } = useApp();
  const { back } = useRouter();
  const { send, sending } = useSendTelegram(code);
  const [phase, setPhase] = useState<Phase>({ k: 'loading' });
  const retries = useRef(0);
  const resumeAt = useRef(0);

  const fetchInfo = useCallback((signal?: AbortSignal) => {
    getStreamInfo(code, signal)
      .then((i) => setPhase(i.streamable ? { k: 'ready', url: i.url, size: i.size } : { k: 'blocked', reason: i.reason }))
      .catch((e) => { if (!isAbort(e)) setPhase(e instanceof ApiError && e.code === 'subscription_required' ? { k: 'loading' } : { k: 'error' }); });
  }, [code]);

  useEffect(() => {
    const c = new AbortController();
    setPhase({ k: 'loading' });
    fetchInfo(c.signal);
    return () => c.abort();
  }, [fetchInfo, epoch]);

  const onFail = useCallback((time: number) => {
    // stream tokens are short-lived: one silent refresh, then fall back to Telegram
    if (retries.current < 1) {
      retries.current += 1;
      resumeAt.current = time;
      fetchInfo();
    } else setPhase({ k: 'error' });
  }, [fetchInfo]);

  const fallback = phase.k === 'blocked' || phase.k === 'error';
  const ftitle = phase.k === 'blocked' ? (phase.reason === 'too_big' ? t('player.tooBigTitle') : t('player.unavailTitle')) : t('player.errorTitle');
  const fdesc = phase.k === 'blocked' ? (phase.reason === 'too_big' ? t('player.tooBigDesc') : t('player.unavailDesc')) : t('player.errorDesc');

  return (
    <div className="flex min-h-full flex-col bg-bg">
      <div className="flex items-center gap-3 px-4 pb-3" style={{ paddingTop: 'calc(var(--sa-top) + 12px)' }}>
        <motion.button whileTap={{ scale: 0.88 }} onClick={() => { haptic.tap(); back(); }} aria-label="back" className="grid h-10 w-10 place-items-center rounded-full bg-surface-2 hairline"><BackIcon /></motion.button>
        <div className="min-w-0"><div className="line-1 text-[16px] font-semibold">{seed?.title ?? `#${code}`}</div>{phase.k === 'ready' && phase.size ? <div className="text-[12px] text-muted">{fmtSize(phase.size)}</div> : null}</div>
      </div>

      {phase.k === 'ready' ? (
        <VideoView url={phase.url} resumeAt={resumeAt.current} onFail={onFail} t={t} title={seed?.title} />
      ) : fallback ? null : (
        <div className="relative w-full bg-black" style={{ aspectRatio: '16 / 9' }}>
          <div className="absolute inset-0 grid place-items-center"><div className="flex flex-col items-center gap-3 text-[13px] text-silver"><span className="spinner" />{t('player.preparing')}</div></div>
        </div>
      )}

      {fallback && (
        <StateView
          className="flex-1"
          icon={<AlertIcon size={28} />}
          title={ftitle}
          desc={fdesc}
          action={<Button loading={sending} onClick={() => void send()} icon={<SendIcon size={18} />}>{t('movie.watchTg')}</Button>}
        />
      )}
    </div>
  );
}

function VideoView({ url, resumeAt, onFail, t, title }: { url: string; resumeAt: number; onFail: (time: number) => void; t: ReturnType<typeof useApp>['t']; title?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const hide = useRef<number>();
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [buf, setBuf] = useState(0);
  const [vol, setVol] = useState(1);
  const [muted, setMuted] = useState(false);
  const [ui, setUi] = useState(true);
  const [drag, setDrag] = useState<number | null>(null);

  const poke = useCallback(() => {
    setUi(true);
    window.clearTimeout(hide.current);
    hide.current = window.setTimeout(() => { if (vid.current && !vid.current.paused) setUi(false); }, 3000);
  }, []);
  useEffect(() => () => window.clearTimeout(hide.current), []);

  const toggle = () => {
    const v = vid.current;
    if (!v) return;
    haptic.tap();
    if (v.paused) void v.play().catch(() => {}); else v.pause();
    poke();
  };

  const frac = dur ? Math.min(1, Math.max(0, (drag ?? cur) / dur)) : 0;
  const seekFrom = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * (dur || 0);
  };

  const fullscreen = () => {
    haptic.tap();
    const el = box.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null;
    const v = vid.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };
    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) { (document.exitFullscreen ?? doc.webkitExitFullscreen)?.call(document); return; }
      if (el?.requestFullscreen) void el.requestFullscreen().catch(() => v?.webkitEnterFullscreen?.());
      else if (el?.webkitRequestFullscreen) el.webkitRequestFullscreen();
      else v?.webkitEnterFullscreen?.();
    } catch { v?.webkitEnterFullscreen?.(); }
  };

  return (
    <div ref={box} className="relative w-full select-none bg-black" style={{ aspectRatio: '16 / 9' }} onClick={() => (ui && playing ? setUi(false) : poke())}>
      <video
        ref={vid} src={url} playsInline preload="metadata" className="absolute inset-0 h-full w-full bg-black object-contain"
        {...({ 'webkit-playsinline': 'true' } as object)} controlsList="nodownload noplaybackrate" disablePictureInPicture
        onLoadedMetadata={(e) => { const v = e.currentTarget; setDur(v.duration || 0); setWaiting(false); if (resumeAt > 0) v.currentTime = resumeAt; }}
        onTimeUpdate={(e) => { const v = e.currentTarget; setCur(v.currentTime); if (v.buffered.length) setBuf(v.buffered.end(v.buffered.length - 1)); }}
        onProgress={(e) => { const v = e.currentTarget; if (v.buffered.length) setBuf(v.buffered.end(v.buffered.length - 1)); }}
        onPlay={() => { setPlaying(true); poke(); }} onPause={() => { setPlaying(false); setUi(true); }}
        onWaiting={() => setWaiting(true)} onStalled={() => setWaiting(true)} onCanPlay={() => setWaiting(false)} onPlaying={() => setWaiting(false)} onSeeked={() => setWaiting(false)}
        onEnded={() => { setPlaying(false); setUi(true); }}
        onVolumeChange={(e) => { setVol(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
        onError={(e) => onFail(e.currentTarget.currentTime)}
        aria-label={title}
      />
      <AnimatePresence>
        {waiting && <motion.div key="w" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-0 grid place-items-center bg-black/30"><span className="spinner" aria-label={t('player.buffering')} /></motion.div>}
      </AnimatePresence>

      <motion.div animate={{ opacity: ui ? 1 : 0 }} transition={{ duration: 0.25 }} className={clsx('absolute inset-0 flex flex-col justify-end', !ui && 'pointer-events-none')}
        style={{ background: 'linear-gradient(0deg, rgb(0 0 0 / .78), transparent 45%, rgb(0 0 0 / .25))' }}>
        <button onClick={(e) => { e.stopPropagation(); toggle(); }} aria-label={playing ? t('player.pause') : t('player.play')} className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-neon/90 text-[#001018]" style={{ boxShadow: '0 0 36px rgb(0 183 255 / .55)' }}>
          {playing ? <PauseIcon size={26} /> : <PlayIcon size={26} className="ml-0.5" />}
        </button>
        <div className="px-3 pb-2.5" onClick={(e) => e.stopPropagation()}>
          <div ref={bar} className="relative flex h-6 touch-none items-center"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(seekFrom(e.clientX)); poke(); }}
            onPointerMove={(e) => { if (drag !== null) setDrag(seekFrom(e.clientX)); }}
            onPointerUp={(e) => { const t0 = seekFrom(e.clientX); if (vid.current && dur) { vid.current.currentTime = t0; setCur(t0); } setDrag(null); haptic.select(); }}
            onPointerCancel={() => setDrag(null)}>
            <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/20">
              <div className="absolute inset-0 origin-left bg-white/30" style={{ transform: `scaleX(${dur ? Math.min(1, buf / dur) : 0})` }} />
              <div className="absolute inset-0 origin-left bg-neon" style={{ transform: `scaleX(${frac})` }} />
            </div>
            <div className="absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-white" style={{ left: `calc(${frac * 100}% - 7px)`, boxShadow: '0 0 10px rgb(0 183 255 / .9)' }} />
          </div>
          <div className="mt-0.5 flex items-center gap-3 text-[12px] tabular-nums text-silver">
            <span>{fmtTime(drag ?? cur)} / {fmtTime(dur)}</span>
            <span className="flex-1" />
            <button aria-label={t('player.mute')} onClick={() => { const v = vid.current; if (v) { v.muted = !v.muted; haptic.tap(); } }} className="text-white"><VolumeIcon size={20} muted={muted || vol === 0} /></button>
            <input type="range" min={0} max={1} step={0.05} value={muted ? 0 : vol} aria-label={t('player.mute')}
              onChange={(e) => { const v = vid.current; if (v) { v.volume = Number(e.target.value); v.muted = Number(e.target.value) === 0; } }}
              className="h-1 w-16 accent-[#00B7FF]" />
            <button aria-label={t('player.fullscreen')} onClick={fullscreen} className="text-white"><FullscreenIcon size={19} /></button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
