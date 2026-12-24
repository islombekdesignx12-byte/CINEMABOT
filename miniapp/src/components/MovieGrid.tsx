import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import type { ApiError, Movie } from '../api';
import { MovieCard } from './MovieCard';
import { ErrorView, GridSkeleton } from './ui';
import { useApp } from '../hooks/useApp';

interface Props {
  items: Movie[];
  loading: boolean;
  loaded: boolean;
  error: ApiError | null;
  hasMore: boolean;
  retry: () => void;
  sentinelRef: (el: Element | null) => void;
  empty: ReactNode;
}

export function MovieGrid({ items, loading, loaded, error, hasMore, retry, sentinelRef, empty }: Props) {
  const { t, online } = useApp();
  if (!loaded && loading) return <GridSkeleton />;
  if (error && !items.length) return <ErrorView code={error.code} offline={!online} onRetry={retry} t={t} />;
  if (loaded && !items.length) return <>{empty}</>;
  return (
    <>
      <div className="grid grid-cols-2 gap-x-3 gap-y-6 px-4">
        {items.map((m, i) => (
          <motion.div key={m.code} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: Math.min(i % 20, 8) * 0.03, ease: [0.16, 1, 0.3, 1] }}>
            <MovieCard movie={m} />
          </motion.div>
        ))}
      </div>
      {hasMore && !error && <div ref={sentinelRef} className="h-10" />}
      {loading && items.length > 0 && <div className="flex justify-center py-6"><span className="spinner" /></div>}
      {error && items.length > 0 && <div className="py-4"><ErrorView code={error.code} offline={!online} onRetry={retry} t={t} /></div>}
    </>
  );
}
