import { motion } from 'framer-motion'
import { useId, useState } from 'react'
import type { SeriesPoint } from '../api'
import { fmtDay } from '../lib/format'
import { useI18n } from '../i18n'

/** Animated area/line chart in plain SVG (no chart library). */
export function AreaChart({ data, color = '#00B7FF', height = 120 }: { data: SeriesPoint[]; color?: string; height?: number }) {
  const { lang } = useI18n()
  const id = useId().replace(/:/g, '')
  const [hover, setHover] = useState<number | null>(null)
  const W = 300, H = 100, pad = 6
  const max = Math.max(1, ...data.map((d) => d.value))
  const x = (i: number) => (data.length > 1 ? (i / (data.length - 1)) * W : W / 2)
  const y = (v: number) => H - pad - (v / max) * (H - pad * 2)
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d.value).toFixed(1)}`).join(' ')
  const area = `${line} L${x(data.length - 1)} ${H} L${x(0)} ${H} Z`
  const h = hover ?? data.length - 1
  const pt = data[h]
  return (
    <div>
      <div className="relative" style={{ height }} onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <defs>
            <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".35" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="rgba(255,255,255,.06)" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />)}
          <motion.path d={area} fill={`url(#g${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.8 }} />
          <motion.path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" style={{ filter: `drop-shadow(0 0 6px ${color})` }}
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: 'easeOut' }} />
          {data.map((d, i) => <rect key={d.day} x={x(i) - W / data.length / 2} y="0" width={W / data.length} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)} />)}
        </svg>
        {pt && (
          <div className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg" style={{ left: `${(x(h) / W) * 100}%`, top: `${(y(pt.value) / H) * 100}%`, background: color, boxShadow: `0 0 10px ${color}` }} />
        )}
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] text-secondary">
        <span>{data[0] && fmtDay(data[0].day, lang)}</span>
        <span className="font-medium text-silver tabular-nums">{pt && `${fmtDay(pt.day, lang)} · ${pt.value}`}</span>
        <span>{data.length > 0 && fmtDay(data[data.length - 1].day, lang)}</span>
      </div>
    </div>
  )
}

export function Bars({ items, color = '#00B7FF' }: { items: { label: string; value: number }[]; color?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value))
  return (
    <div className="space-y-2.5">
      {items.map((i, n) => (
        <div key={i.label}>
          <div className="mb-1 flex justify-between text-xs"><span className="text-silver">{i.label}</span><span className="tabular-nums text-secondary">{i.value}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-white/6">
            <motion.div className="h-full rounded-full" style={{ background: color, boxShadow: `0 0 10px ${color}66` }} initial={{ width: 0 }} animate={{ width: `${(i.value / max) * 100}%` }} transition={{ delay: 0.1 + n * 0.05, duration: 0.7, ease: 'easeOut' }} />
          </div>
        </div>
      ))}
    </div>
  )
}
