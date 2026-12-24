export const nf = new Intl.NumberFormat('en-US')

export function fmtNum(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—'
  return nf.format(Math.round(n)).replace(/,/g, ' ')
}

export function fmtCompact(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, '') + 'M'
  if (n >= 10_000) return (n / 1000).toFixed(n >= 100_000 ? 0 : 1).replace(/\.0$/, '') + 'k'
  return String(n)
}

export function fmtBytes(b: number | null | undefined): string {
  if (b === null || b === undefined) return '—'
  const u = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let v = b
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024
    i++
  }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${u[i]}`
}

export interface UnitNames {
  d: string
  h: string
  m: string
  s: string
}

export function fmtUptime(sec: number, u: UnitNames): string {
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.floor(sec % 60)
  const parts: string[] = []
  if (d) parts.push(`${d}${u.d}`)
  if (d || h) parts.push(`${h}${u.h}`)
  if (!d) parts.push(`${m}${u.m}`)
  if (!d && !h) parts.push(`${s}${u.s}`)
  return parts.join(' ')
}

const LOCALES: Record<string, string> = { uz: 'uz-Latn', ru: 'ru-RU', en: 'en-GB' }

function dtf(lang: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat(LOCALES[lang] ?? 'en-GB', opts)
  } catch {
    return new Intl.DateTimeFormat('en-GB', opts)
  }
}

const UZ_MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek']
const p2 = (n: number) => String(n).padStart(2, '0')

// Uzbek month names are written by hand: browsers' ICU data for "uz" is incomplete on many devices.
export function fmtDate(ts: number | null | undefined, lang: string, withTime = true): string {
  if (!ts) return '—'
  const d = new Date(ts * 1000)
  if (lang === 'uz') {
    const base = `${p2(d.getDate())} ${UZ_MONTHS[d.getMonth()]} ${d.getFullYear()}`
    return withTime ? `${base}, ${p2(d.getHours())}:${p2(d.getMinutes())}` : base
  }
  const o: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' }
  if (withTime) Object.assign(o, { hour: '2-digit', minute: '2-digit', hour12: false })
  return dtf(lang, o).format(d)
}

export function fmtDay(day: string, lang: string): string {
  const d = new Date(day + 'T12:00:00')
  if (lang === 'uz') return `${d.getDate()} ${UZ_MONTHS[d.getMonth()]}`
  return dtf(lang, { day: 'numeric', month: 'short' }).format(d)
}

export function fmtDayShort(day: string): string {
  return String(Number(day.slice(8, 10)))
}

export function fmtRel(ts: number | null | undefined, now = Date.now() / 1000): { n: number; unit: 'm' | 'h' | 'd' | 'now' } {
  if (!ts) return { n: 0, unit: 'now' }
  const diff = Math.max(0, now - ts)
  if (diff < 60) return { n: 0, unit: 'now' }
  if (diff < 3600) return { n: Math.floor(diff / 60), unit: 'm' }
  if (diff < 86400) return { n: Math.floor(diff / 3600), unit: 'h' }
  return { n: Math.floor(diff / 86400), unit: 'd' }
}

export function initials(name: string | null | undefined): string {
  const s = (name ?? '').trim()
  if (!s) return '?'
  const parts = s.split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?'
}

export function prettyKey(k: string): string {
  return k.replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
}
