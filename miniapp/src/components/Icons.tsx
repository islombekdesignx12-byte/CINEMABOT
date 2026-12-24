import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

interface IP { size?: number; className?: string; }
const base = (size: number) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });
const Svg = ({ size = 22, className, children }: IP & { children: ReactNode }) => <svg {...base(size)} className={className} aria-hidden>{children}</svg>;

export const SearchIcon = (p: IP) => <Svg {...p}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></Svg>;
export const BackIcon = (p: IP) => <Svg {...p}><path d="m15 5-7 7 7 7" /></Svg>;
export const CloseIcon = (p: IP) => <Svg {...p}><path d="M6 6l12 12M18 6 6 18" /></Svg>;
export const ChevronDown = (p: IP) => <Svg {...p}><path d="m6 9 6 6 6-6" /></Svg>;
export const CheckIcon = (p: IP) => <Svg {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Svg>;
export const StarIcon = ({ size = 14, className }: IP) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden><path d="m12 2.8 2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2 6.3 20.3l1.2-6.4L2.8 9.5l6.4-.8z" /></svg>
);
export const PlayIcon = ({ size = 22, className }: IP) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden><path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z" /></svg>
);
export const PauseIcon = ({ size = 22, className }: IP) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden><rect x="6" y="5" width="4.2" height="14" rx="1.2" /><rect x="13.8" y="5" width="4.2" height="14" rx="1.2" /></svg>
);
export const SendIcon = (p: IP) => <Svg {...p}><path d="M21 4 10 14M21 4l-7 17-4-7-7-4z" /></Svg>;
export const VolumeIcon = ({ muted, ...p }: IP & { muted?: boolean }) => (
  <Svg {...p}><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z" fill="currentColor" />{muted ? <path d="m16 9.5 5 5M21 9.5l-5 5" /> : <><path d="M15.5 9a4 4 0 0 1 0 6" /><path d="M18 6.5a7.5 7.5 0 0 1 0 11" /></>}</Svg>
);
export const FullscreenIcon = (p: IP) => <Svg {...p}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></Svg>;
export const ShieldIcon = (p: IP) => <Svg {...p}><path d="M12 3 5 6v5.5c0 4.3 2.8 7.8 7 9.5 4.2-1.7 7-5.2 7-9.5V6z" /><path d="m9 12 2.2 2.2L15 10.5" /></Svg>;
export const WifiOff = (p: IP) => <Svg {...p}><path d="M3 3l18 18M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 3.6-2.2M12 20h.01M19 12.9a10 10 0 0 0-5.7-2.8M2 8.8a15 15 0 0 1 4.6-2.7M22 8.8A15 15 0 0 0 11 5" /></Svg>;
export const AlertIcon = (p: IP) => <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5h.01" /></Svg>;
export const FilmIcon = (p: IP) => <Svg {...p}><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4" /></Svg>;
export const ChevronRight = (p: IP) => <Svg {...p}><path d="m9 5 7 7-7 7" /></Svg>;

export const HeartPath = 'M12 20.4s-7.6-4.6-9.2-9.6C1.7 7.4 3.7 4.4 6.9 4.4c1.9 0 3.5 1 5.1 3 1.6-2 3.2-3 5.1-3 3.2 0 5.2 3 4.1 6.4-1.6 5-9.2 9.6-9.2 9.6z';

/* ---- animated nav icons (transform-based micro-animation when active) ---- */
const pop = { type: 'spring', stiffness: 500, damping: 18 } as const;
interface NI { active: boolean }

export const NavHome = ({ active }: NI) => (
  <motion.svg {...base(24)} animate={{ scale: active ? 1.08 : 1 }} transition={pop} aria-hidden>
    <path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
    <motion.path d="M12 16.2v0" strokeWidth="2.4" animate={{ y: active ? -1.5 : 0, opacity: active ? 1 : 0 }} />
  </motion.svg>
);
export const NavCatalog = ({ active }: NI) => (
  <motion.svg {...base(24)} animate={{ rotate: active ? 90 : 0 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} aria-hidden>
    {[[4, 4], [14, 4], [4, 14], [14, 14]].map(([x, y], i) => (
      <motion.rect key={i} x={x} y={y} width="6" height="6" rx="1.8" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        animate={{ scale: active ? [1, 0.7, 1] : 1, fill: active ? 'rgba(0,183,255,0.28)' : 'rgba(0,183,255,0)' }} transition={{ duration: 0.45, delay: i * 0.05 }} />
    ))}
  </motion.svg>
);
export const NavHeart = ({ active }: NI) => (
  <motion.svg {...base(24)} animate={{ scale: active ? [1, 1.22, 1] : 1 }} transition={{ duration: 0.45 }} aria-hidden>
    <motion.path d={HeartPath} animate={{ fill: active ? 'rgba(0,183,255,0.3)' : 'rgba(0,183,255,0)' }} />
  </motion.svg>
);
export const NavUser = ({ active }: NI) => (
  <motion.svg {...base(24)} animate={{ y: active ? [0, -2, 0] : 0 }} transition={{ duration: 0.4 }} aria-hidden>
    <motion.circle cx="12" cy="8.5" r="3.6" animate={{ fill: active ? 'rgba(0,183,255,0.3)' : 'rgba(0,183,255,0)' }} />
    <path d="M4.5 20c.6-3.6 3.6-5.6 7.5-5.6s6.9 2 7.5 5.6" />
  </motion.svg>
);
