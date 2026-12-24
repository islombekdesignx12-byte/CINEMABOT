import { memo, useState } from 'react';
import clsx from 'clsx';
import type { Movie } from '../api';
import { useApp } from '../hooks/useApp';
import { accentFor, hash, rng } from '../lib/poster';

interface Props {
  movie: Movie;
  /** 'poster' = 2:3 portrait, 'wide' = 16:10 backdrop crop */
  shape?: 'poster' | 'wide';
  className?: string;
  eager?: boolean;
  /** artwork only, no title/year block (caller overlays its own text) */
  bare?: boolean;
}

/** Real poster when available; otherwise artwork generated from the movie's own data only. */
export const Poster = memo(function Poster({ movie, shape = 'poster', className, eager, bare }: Props) {
  const { genreLabel } = useApp();
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const wide = shape === 'wide';
  const accent = accentFor(movie.genre, movie.code);
  const r = rng(hash(`${movie.code}:${movie.title}`));
  const ax = Math.round(15 + r() * 70);
  const ay = Math.round(10 + r() * 45);
  const bx = Math.round(r() * 100);
  const angle = Math.round(r() * 360);
  const showImg = !!movie.poster_url && !failed;
  const genre = genreLabel(movie.genre);

  return (
    <div className={clsx('poster', className)} style={{ aspectRatio: wide ? '16 / 10' : '2 / 3' }}>
      {/* generated artwork (always rendered as the base / fallback) */}
      <div className="absolute inset-0" style={{
        background: [
          `radial-gradient(120% 85% at ${ax}% ${ay}%, ${accent}8c 0%, ${accent}26 42%, transparent 70%)`,
          `radial-gradient(90% 70% at ${bx}% 108%, rgb(0 183 255 / .22), transparent 65%)`,
          `linear-gradient(${angle}deg, #101319 0%, #08090c 100%)`,
        ].join(','),
      }} />
      <div className="absolute inset-0 opacity-[.07]" style={{ backgroundImage: 'repeating-linear-gradient(115deg, #fff 0 1px, transparent 1px 7px)' }} />
      {movie.year && !bare ? (
        <div className={clsx('poster-year absolute select-none text-white/[.07]', wide ? 'wide -right-[2%] -bottom-[6%]' : '-right-[6%] top-[14%]')} aria-hidden>
          {String(movie.year).slice(-wide ? 4 : 2)}
        </div>
      ) : null}
      <div className="absolute inset-x-0 top-0 flex items-center justify-between" style={{ padding: wide ? '3.2cqw' : '7cqw' }}>
        <span className={clsx('poster-kicker line-1', wide && 'wide')} style={{ color: accent }}>{genre || 'ISLOMBEK STUDIOS'}</span>
        <span className="h-[2px] w-[10cqw] shrink-0 rounded-full" style={{ background: accent, opacity: 0.8 }} />
      </div>
      {!bare && <div className="absolute inset-x-0 bottom-0" style={{ padding: wide ? '3.4cqw' : '7cqw', background: 'linear-gradient(0deg, rgb(5 5 5 / .85), transparent)' }}>
        <div className={clsx('poster-title text-silver-grad', wide ? 'wide line-2' : 'line-3')}>{movie.title}</div>
        <div className="mt-[3cqw] flex items-center gap-[2.4cqw] text-white/55" style={{ fontSize: 'clamp(9px, 4.4cqw, 15px)' }}>
          <span className="h-px w-[8cqw] bg-white/30" />
          {movie.year ? <span>{movie.year}</span> : null}
        </div>
      </div>}
      {showImg && (
        <img
          src={movie.poster_url!}
          alt={movie.title}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={clsx('absolute inset-0 h-full w-full object-cover transition-opacity duration-500', loaded ? 'opacity-100' : 'opacity-0')}
        />
      )}
      <div className="pointer-events-none absolute inset-0 rounded-[inherit]" style={{ boxShadow: 'inset 0 0 0 1px rgb(255 255 255 / .09)' }} />
    </div>
  );
});
