import { AnimatePresence, motion } from 'framer-motion'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { Icon } from './Icon'
import { useI18n } from '../i18n'

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const { t } = useI18n()
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
          <motion.div role="dialog" aria-modal="true" aria-label={title}
            initial={{ y: 40, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className={cn('relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-line-strong bg-surface-2 shadow-2xl md:rounded-3xl', wide ? 'md:max-w-2xl' : 'md:max-w-md')}>
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <h3 className="text-base font-semibold">{title}</h3>
              <button onClick={onClose} aria-label={t('common.close')} className="grid size-8 place-items-center rounded-lg text-secondary hover:bg-white/8 hover:text-white"><Icon name="x" className="size-4" /></button>
            </div>
            <div className="overflow-y-auto px-5 py-4">{children}</div>
            {footer && <div className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 pb-safe sm:flex-row sm:justify-end">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

interface ToastItem { id: number; text: string; kind: 'ok' | 'bad' }
const ToastCtx = createContext<(text: string, kind?: 'ok' | 'bad') => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const push = useCallback((text: string, kind: 'ok' | 'bad' = 'ok') => {
    const id = Date.now() + Math.random()
    setItems((x) => [...x.slice(-2), { id, text, kind }])
    window.setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3600)
  }, [])
  const value = useMemo(() => push, [push])
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {items.map((i) => (
            <motion.div key={i.id} layout initial={{ opacity: 0, y: -16, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }}
              className={cn('pointer-events-auto flex max-w-md items-center gap-2.5 rounded-xl border bg-surface-3 px-4 py-3 text-sm shadow-xl', i.kind === 'ok' ? 'border-ok/30' : 'border-bad/40')}>
              <Icon name={i.kind === 'ok' ? 'check' : 'alert'} className={cn('size-4 shrink-0', i.kind === 'ok' ? 'text-ok' : 'text-bad')} />
              {i.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  )
}
