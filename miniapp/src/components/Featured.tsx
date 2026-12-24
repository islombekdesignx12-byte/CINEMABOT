import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import type { Movie } from '../api';
import { useApp } from '../hooks/useApp';
import { useRouter } from '../hooks/useRouter';
import { fmtRating } from '../lib/format';
import { haptic } from '../lib/tg';
import { PlayIcon, StarIcon } from './Icons';
import { Poster } from './Poster';
import { Skel } from './ui';

export function Featured({ movies }: { movies: Movie[] | null }) {
  const { push } = useRouter();
  const { t, genreLabel } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);

  if (!movies) return <div className="px-4"><Skel className="aspect-[16/11] w-full rounded-3xl" /></div>;
  if (!movies.length) return null;

  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    const i = Math.round(el.scrollLeft / (el.firstElementChild ? (el.firstElementChild as HTMLElement).offsetWidth + 12 : 1));
    if (i !== idx) { setIdx(i); haptic.select(); }
  };

  return (
    <div>
      <div ref={ref} onScroll={onScroll} className="no-bar flex snap-x gap-3 overflow-x-auto px-4">
        {movies.map((m, i) => {
          const rating = fmtRating(m.rating);
          return (
            <motion.div
              key={m.code}
              role="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => { haptic.tap(); push({ name: 'movie', code: m.code, movie: m }); }}
              className="snap-center relative w-[86%] shrink-0 overflow-hidden rounded-3xl shadow-card"
            >
              <Poster movie={m} bare shape="wide" eager={i === 0} className="w-full" />
              <div className="absolute inset-0" style={{ background: 'linear-gradient(0deg, rgb(5 5 5 / .92) 6%, rgb(5 5 5 / .15) 55%, transparent)' }} />
              <div className="absolute inset-x-0 bottom-0 flex items-end gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11.5px] text-silver">
                    {rating && <span className="flex items-center gap-1 font-semibold text-white"><StarIcon size={11} className="text-neon" />{rating}</span>}
                    <span className="line-1">{[m.year, genreLabel(m.genre)].filter(Boolean).join(' · ')}</span>
                  </div>
                  <div className="line-1 mt-1 text-[18px] font-semibold leading-tight">{m.title}</div>
                </div>
                <span className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-neon px-3.5 text-[13px] font-semibold text-[#001018] shadow-neon">
                  <PlayIcon size={13} />{t('common.watch')}
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>
      {movies.length > 1 && (
        <div className="mt-3 flex justify-center gap-1.5">
          {movies.map((m, i) => (
            <motion.i key={m.code} animate={{ width: i === idx ? 18 : 6, opacity: i === idx ? 1 : 0.35 }}
              className={clsx('h-1.5 rounded-full', i === idx ? 'bg-neon' : 'bg-silver')} />
          ))}
        </div>
      )}
    </div>
  );
}
