import { motion, useReducedMotion } from 'framer-motion';
import { useEffect } from 'react';
import { Logo } from '../components/Logo';
import { readStore, writeStore } from '../lib/storage';

const KEY = 'is_intro_seen';
export const introIsFirst = () => readStore(KEY) !== '1';

/** Full intro on first launch, a ~600 ms quick reveal afterwards, near-instant with reduced motion. */
export function Intro({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion();
  const full = introIsFirst() && !reduce;
  useEffect(() => {
    const id = window.setTimeout(() => { writeStore(KEY, '1'); onDone(); }, reduce ? 250 : full ? 3600 : 700);
    return () => window.clearTimeout(id);
  }, [full, reduce, onDone]);

  return (
    <motion.div className="fixed inset-0 z-[100] grid place-items-center overflow-hidden bg-bg" initial={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.04 }} transition={{ duration: 0.45 }}>
      {/* neon light slowly appearing */}
      <motion.div aria-hidden className="absolute h-[420px] w-[420px] rounded-full" style={{ background: 'radial-gradient(circle, rgba(0,183,255,.45) 0%, rgba(0,183,255,.12) 40%, transparent 70%)', willChange: 'transform, opacity' }}
        initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: reduce ? 0.6 : [0, 0.9, 0.55], scale: reduce ? 1 : [0.4, 1.1, 1] }} transition={{ duration: full ? 2.4 : 0.6, ease: 'easeOut' }} />
      <div className="relative flex flex-col items-center">
        <motion.div className="relative" initial={{ opacity: 0, scale: full ? 0.55 : 0.85, filter: full ? 'blur(14px)' : 'blur(0px)' }}
          animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} transition={{ delay: full ? 0.8 : 0, duration: full ? 1.1 : 0.4, ease: [0.16, 1, 0.3, 1] }}>
          <Logo size={148} />
          {/* silver shine sweep */}
          {!reduce && <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[30%]">
            <motion.div className="absolute -inset-y-4 w-1/3 -skew-x-12" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.75), transparent)' }}
              initial={{ x: '-120%' }} animate={{ x: '380%' }} transition={{ delay: full ? 1.7 : 0.25, duration: 0.9, ease: 'easeInOut' }} />
          </div>}
        </motion.div>
        <motion.div className="mt-7 text-center" initial={{ opacity: 0, y: 14, letterSpacing: '0.5em' }} animate={{ opacity: 1, y: 0, letterSpacing: '0.28em' }} transition={{ delay: full ? 2.2 : 0.2, duration: full ? 0.9 : 0.4, ease: 'easeOut' }}>
          <div className="silver-text text-[22px] font-extrabold">ISLOMBEK</div>
          <div className="mt-1 text-[11px] font-semibold text-neon" style={{ textShadow: '0 0 12px rgba(0,183,255,.8)' }}>STUDIOS</div>
        </motion.div>
      </div>
    </motion.div>
  );
}
