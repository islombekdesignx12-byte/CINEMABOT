import { memo } from 'react';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import type { Movie } from '../api';
import { useApp } from '../hooks/useApp';
import { useRouter } from '../hooks/useRouter';
import { fmtRating } from '../lib/format';
import { haptic } from '../lib/tg';
import { HeartButton } from './HeartButton';
import { StarIcon } from './Icons';
import { Poster } from './Poster';

interface Props {
  movie: Movie;
  className?: string;
  /** hide the favorite heart (rails keep it minimal) */
  noHeart?: boolean;
}

export const MovieCard = memo(function MovieCard({ movie, className, noHeart }: Props) {
  const { push } = useRouter();
  const { t, genreLabel, isFav, toggleFav } = useApp();
  const rating = fmtRating(movie.rating);
  const open = () => { haptic.tap(); push({ name: 'movie', code: movie.code, movie }); };
  const fav = isFav(movie);

  return (
    <motion.div
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => { if (e.key === 'Enter') open(); }}
      whileTap={{ scale: 0.965 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      className={clsx('group block min-w-0 text-left', className)}
    >
      <div className="relative">
        <Poster movie={movie} className="rounded-2xl shadow-card" />
        {rating && (
          <span className="glass absolute left-2 top-2 flex items-center gap-1 rounded-full px-2 py-[3px] text-[11px] font-semibold text-white">
            <StarIcon size={11} className="text-neon" />{rating}
          </span>
        )}
        {!noHeart && (
          <span className="glass absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full">
            <HeartButton active={fav} onToggle={() => void toggleFav(movie)} size={17} className="h-8 w-8" />
          </span>
        )}
      </div>
      <h3 className="line-1 mt-2.5 text-[14px] font-semibold leading-tight">{movie.title}</h3>
      <p className="line-1 mt-0.5 text-[12px] text-muted">
        {[movie.year, genreLabel(movie.genre)].filter(Boolean).join(' · ')}
      </p>
      <span className="mt-2 flex h-8 w-full items-center justify-center rounded-xl bg-neon/10 text-[12.5px] font-semibold text-neon shadow-[inset_0_0_0_1px_rgb(0_183_255/.35)] transition-colors group-active:bg-neon/25">
        {t('common.watch')}
      </span>
    </motion.div>
  );
});
