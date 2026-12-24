import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import { HeartPath } from './Icons';

interface Props {
  active: boolean;
  onToggle: () => void;
  size?: number;
  className?: string;
  label?: string;
}

const DOTS = Array.from({ length: 7 }, (_, i) => (i / 7) * Math.PI * 2);

export function HeartButton({ active, onToggle, size = 22, className, label }: Props) {
  return (
    <motion.button
      type="button"
      aria-label={label ?? 'favorite'}
      aria-pressed={active}
      whileTap={{ scale: 0.82 }}
      onClick={(e) => { e.stopPropagation(); onToggle(); }}
      className={clsx('relative grid place-items-center rounded-full', className)}
    >
      <motion.svg
        key={String(active)}
        width={size} height={size} viewBox="0 0 24 24"
        initial={{ scale: active ? 0.5 : 1 }}
        animate={{ scale: active ? [0.5, 1.35, 1] : 1 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        style={{ filter: active ? 'drop-shadow(0 0 8px rgb(0 183 255 / .7))' : undefined }}
      >
        <path d={HeartPath} fill={active ? '#00B7FF' : 'none'} stroke={active ? '#00B7FF' : '#C0C0C0'} strokeWidth="1.8" strokeLinejoin="round" />
      </motion.svg>
      <AnimatePresence>
        {active && DOTS.map((a, i) => (
          <motion.i
            key={i + String(active)}
            className="pointer-events-none absolute left-1/2 top-1/2 h-1 w-1 rounded-full bg-neon"
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{ x: Math.cos(a) * size * 0.95, y: Math.sin(a) * size * 0.95, opacity: 0, scale: 0.3 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
          />
        ))}
      </AnimatePresence>
    </motion.button>
  );
}
