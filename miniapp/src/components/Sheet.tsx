import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import { useBackHandler } from '../lib/back';
import { haptic } from '../lib/tg';
import { CheckIcon } from './Icons';

interface SheetProps { open: boolean; onClose: () => void; title: string; children: ReactNode }

export function Sheet({ open, onClose, title, children }: SheetProps) {
  useBackHandler(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <div className="absolute inset-0 z-50">
          <motion.div className="absolute inset-0 bg-black/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog" aria-label={title}
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => { if (i.offset.y > 90 || i.velocity.y > 600) onClose(); }}
            className="absolute inset-x-0 bottom-0 flex max-h-[78%] flex-col rounded-t-[28px] bg-surface hairline"
            style={{ paddingBottom: 'var(--sa-bottom)' }}
          >
            <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/20" />
            <h3 className="px-5 pb-2 pt-3 text-[17px] font-semibold">{title}</h3>
            <div className="scroll-y px-3 pb-4">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function OptionRow({ label, active, onClick, hint }: { label: string; active: boolean; onClick: () => void; hint?: string | number }) {
  return (
    <motion.button whileTap={{ scale: 0.98 }} onClick={() => { haptic.select(); onClick(); }}
      className={clsx('flex w-full items-center justify-between rounded-2xl px-4 py-3.5 text-left text-[15px]', active ? 'bg-neon/10 text-neon' : 'text-white')}>
      <span>{label}</span>
      <span className="flex items-center gap-3 text-[12px] text-muted">
        {hint !== undefined && <span>{hint}</span>}
        {active && <CheckIcon size={18} className="text-neon" />}
      </span>
    </motion.button>
  );
}
