import { useId } from 'react';

/** The ISLOMBEK STUDIOS "IS" monogram (same artwork as /logo.svg), inline so parts can be animated. */
const S_PATH = 'M178 84c-4-17-19-26-38-26-22 0-37 11-37 28 0 16 13 23 37 29 24 6 38 13 38 31 0 18-16 30-39 30-22 0-38-9-42-28';

export function Logo({ size = 40, glow = true, className = '' }: { size?: number; glow?: boolean; className?: string }) {
  const u = useId().replace(/:/g, '');
  const id = (n: string) => `${n}-${u}`;
  return (
    <svg viewBox="0 0 240 240" width={size} height={size} className={className} role="img" aria-label="ISLOMBEK STUDIOS">
      <defs>
        <radialGradient id={id('bg')} cx="50%" cy="46%" r="62%"><stop offset="0" stopColor="#0b1c2b" /><stop offset=".55" stopColor="#07090c" /><stop offset="1" stopColor="#050505" /></radialGradient>
        <linearGradient id={id('metal')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" /><stop offset=".22" stopColor="#d9dde2" /><stop offset=".48" stopColor="#8d949c" /><stop offset=".62" stopColor="#e9edf1" /><stop offset=".82" stopColor="#9aa1a9" /><stop offset="1" stopColor="#5d636a" />
        </linearGradient>
        <linearGradient id={id('edge')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2a3138" /><stop offset="1" stopColor="#0a0d10" /></linearGradient>
        <linearGradient id={id('rim')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#00B7FF" stopOpacity=".95" /><stop offset=".5" stopColor="#00B7FF" stopOpacity=".12" /><stop offset="1" stopColor="#00B7FF" stopOpacity=".7" /></linearGradient>
        <filter id={id('glow')} x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="7" result="b" /><feColorMatrix in="b" type="matrix" values="0 0 0 0 0  0 0 0 0 .72  0 0 0 0 1  0 0 0 .9 0" /></filter>
      </defs>
      <rect x="8" y="8" width="224" height="224" rx="52" fill={`url(#${id('bg')})`} />
      <rect x="9.5" y="9.5" width="221" height="221" rx="50.5" fill="none" stroke={`url(#${id('rim')})`} strokeWidth="2" />
      {glow && (
        <g filter={`url(#${id('glow')})`} opacity=".85" className="is-halo">
          <rect x="62" y="58" width="26" height="124" rx="8" fill="#00B7FF" />
          <path d={S_PATH} fill="none" stroke="#00B7FF" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      <g transform="translate(3.5 5)">
        <rect x="62" y="58" width="26" height="124" rx="8" fill={`url(#${id('edge')})`} />
        <path d={S_PATH} fill="none" stroke={`url(#${id('edge')})`} strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <rect x="62" y="58" width="26" height="124" rx="8" fill={`url(#${id('metal')})`} />
      <path d={S_PATH} fill="none" stroke={`url(#${id('metal')})`} strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" />
      <g fill="none" stroke="#fff" strokeLinecap="round" opacity=".8">
        <path d="M70 70V170" strokeWidth="3" />
        <path d="M172 82c-4-12-16-19-32-19-18 0-30 8-30 21 0 12 11 18 32 23" strokeWidth="3" />
      </g>
    </svg>
  );
}
