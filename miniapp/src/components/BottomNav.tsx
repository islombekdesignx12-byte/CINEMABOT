import { motion } from 'framer-motion';
import clsx from 'clsx';
import { useApp } from '../hooks/useApp';
import { haptic } from '../lib/tg';

export type Tab = 'home' | 'catalog' | 'favorites' | 'profile';
const icons: Record<Tab, (a: boolean) => JSX.Element> = {
  home: (a) => <motion.svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" animate={{ y: a ? -1 : 0 }}><path d="M3.5 11 12 4l8.5 7" /><path d="M6 9.8V20h4.5v-5h3v5H18V9.8" /></motion.svg>,
  catalog: (a) => <motion.svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" animate={{ rotate: a ? 90 : 0 }}><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></motion.svg>,
  favorites: (a) => <motion.svg viewBox="0 0 24 24" width="24" height="24" strokeWidth="1.8" strokeLinejoin="round" stroke="currentColor" fill={a ? 'currentColor' : 'none'} animate={{ scale: a ? [1, 1.25, 1] : 1 }}><path d="M12 20.6 4.1 12.9a5 5 0 0 1 7-7.2l.9.9.9-.9a5 5 0 0 1 7 7.2z" /></motion.svg>,
  profile: (a) => <motion.svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" animate={{ y: a ? -1 : 0 }}><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5" /></motion.svg>,
};

export function BottomNav({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const { t } = useApp();
  const items: Tab[] = ['home', 'catalog', 'favorites', 'profile'];
  return (
    <nav className="glass fixed inset-x-0 bottom-0 z-30 border-t border-line" style={{ paddingBottom: 'var(--sab)' }}>
      <ul className="mx-auto flex max-w-[560px] justify-around px-2 pt-1.5">
        {items.map((k) => {
          const a = tab === k;
          return (
            <li key={k} className="relative flex-1">
              <button onClick={() => { if (!a) haptic.select(); onChange(k); }} className={clsx('relative flex w-full flex-col items-center gap-0.5 py-1.5 text-[10.5px] font-semibold transition-colors', a ? 'text-neon' : 'text-mute')} aria-current={a ? 'page' : undefined}>
                {a && <motion.span layoutId="nav-pill" className="absolute inset-x-3 -top-1.5 h-[3px] rounded-full bg-neon shadow-glow" transition={{ type: 'spring', stiffness: 500, damping: 34 }} />}
                <span style={a ? { filter: 'drop-shadow(0 0 8px rgba(0,183,255,.7))' } : undefined}>{icons[k](a)}</span>
                {t(`nav.${k}` as const)}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
