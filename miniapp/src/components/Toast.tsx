import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import { useApp } from '../hooks/useApp';
import { AlertIcon, CheckIcon, SendIcon } from './Icons';

export function Toasts({ lifted }: { lifted: boolean }) {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="pointer-events-none absolute inset-x-0 z-[60] flex flex-col items-center gap-2 px-4"
      style={{ bottom: lifted ? 'calc(var(--nav-h) + var(--sa-bottom) + 12px)' : 'calc(var(--sa-bottom) + 16px)' }}>
      <AnimatePresence>
        {toasts.map((m) => (
          <motion.div key={m.id} layout
            initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={() => dismissToast(m.id)}
            className="glass pointer-events-auto flex w-full max-w-[420px] items-center gap-3 rounded-2xl px-4 py-3 shadow-card hairline">
            <span className={clsx('grid h-8 w-8 shrink-0 place-items-center rounded-full', m.kind === 'error' ? 'bg-red-500/15 text-red-400' : 'bg-neon/15 text-neon')}>
              {m.kind === 'error' ? <AlertIcon size={18} /> : m.kind === 'success' ? <CheckIcon size={18} /> : <SendIcon size={16} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-medium leading-snug">{m.text}</span>
              {m.sub && <span className="block text-[12px] text-muted">{m.sub}</span>}
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
