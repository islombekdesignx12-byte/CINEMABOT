import type { ReactNode } from 'react';
import type { Movie } from '../api';
import { MovieCard } from './MovieCard';
import { CardSkeleton } from './ui';
import { ChevronRight } from './Icons';
import { motion } from 'framer-motion';

interface Props { title: string; movies: Movie[] | null; onAll?: () => void; allLabel?: string; right?: ReactNode }

export function Rail({ title, movies, onAll, allLabel }: Props) {
  if (movies && movies.length === 0) return null;
  return (
    <section className="mt-8">
      <div className="mb-3 flex items-end justify-between px-4">
        <h2 className="text-[19px] font-semibold tracking-tight">{title}</h2>
        {onAll && (
          <motion.button whileTap={{ scale: 0.94 }} onClick={onAll} className="flex items-center gap-0.5 text-[13px] text-silver">
            {allLabel}<ChevronRight size={14} />
          </motion.button>
        )}
      </div>
      <div className="no-bar flex gap-3 overflow-x-auto scroll-px-4 px-4 pb-1 snap-x">
        {movies
          ? movies.map((m) => <MovieCard key={m.code} movie={m} noHeart className="w-[136px] shrink-0 snap-start" />)
          : Array.from({ length: 4 }, (_, i) => <CardSkeleton key={i} w="w-[136px]" />)}
      </div>
    </section>
  );
}
