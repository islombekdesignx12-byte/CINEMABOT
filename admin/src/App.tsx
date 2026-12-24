import { AnimatePresence, motion } from 'framer-motion'
import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react'
import { api, ApiError, onAuthError, type Me } from './api'
import { Icon, Logo, type IconName } from './components/Icon'
import { Button, Spinner } from './components/ui'
import { useOnline } from './hooks/useOnline'
import { LANGS, useI18n, type Key } from './i18n'
import { AuthCtx } from './lib/auth'
import { cn } from './lib/cn'
import { errorText } from './lib/errors'
import { ALL_ROUTES, isRoute, navigate, useRoute, type Route } from './lib/router'
import { getInitData, tg } from './lib/telegram'

const PAGES: Record<Route, ComponentType> = {
  dashboard: lazy(() => import('./pages/Dashboard')),
  users: lazy(() => import('./pages/Users')),
  broadcast: lazy(() => import('./pages/Broadcast')),
  requests: lazy(() => import('./pages/Requests')),
  channels: lazy(() => import('./pages/Channels')),
  trends: lazy(() => import('./pages/Trends')),
  settings: lazy(() => import('./pages/Settings')),
}
const ICONS: Record<Route, IconName> = { dashboard: 'dashboard', users: 'users', broadcast: 'send', requests: 'inbox', channels: 'hash', trends: 'trend', settings: 'settings' }
// Limited admins may only see these (the server enforces it as well).
const LIMITED: Route[] = ['requests', 'trends']
const allowed = (m: Me): Route[] => (m.role === 'super' ? ALL_ROUTES : m.role === 'limited' ? LIMITED : [])

function Center({ icon, title, text, children, tone = 'neon' }: { icon: IconName; title: string; text?: string; children?: React.ReactNode; tone?: 'neon' | 'bad' }) {
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="flex max-w-sm flex-col items-center gap-4 text-center">
        <div className={cn('grid size-16 place-items-center rounded-2xl border', tone === 'neon' ? 'border-neon/30 bg-neon/10 text-neon' : 'border-bad/30 bg-bad/10 text-bad')}><Icon name={icon} className="size-7" /></div>
        <h1 className="text-xl font-bold">{title}</h1>
        {text && <p className="text-sm text-silver">{text}</p>}
        {children}
      </motion.div>
    </div>
  )
}

function LangSwitch({ className }: { className?: string }) {
  const { lang, setLang } = useI18n()
  return (
    <div className={cn('flex rounded-xl border border-line bg-surface p-1', className)} role="group" aria-label="Language">
      {LANGS.map((l) => (
        <button key={l.code} onClick={() => setLang(l.code)} aria-pressed={lang === l.code} className={cn('h-8 flex-1 rounded-lg px-2.5 text-xs font-semibold transition-colors', lang === l.code ? 'bg-neon/15 text-neon' : 'text-secondary hover:text-white')}>{l.short}</button>
      ))}
    </div>
  )
}

type Boot = { s: 'loading' } | { s: 'ok'; me: Me } | { s: 'noinit' } | { s: 'expired' } | { s: 'denied'; blocked: boolean } | { s: 'error'; msg: string }

export default function App() {
  const { t } = useI18n()
  const online = useOnline()
  const route = useRoute()
  const [boot, setBoot] = useState<Boot>(() => (getInitData() ? { s: 'loading' } : { s: 'noinit' }))
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!getInitData()) return
    const ac = new AbortController()
    api.me(ac.signal).then((me) => setBoot(me.is_admin ? { s: 'ok', me } : { s: 'denied', blocked: false }))
      .catch((e: unknown) => {
        if ((e as Error)?.name === 'AbortError') return
        if (e instanceof ApiError && e.status === 403) setBoot({ s: 'denied', blocked: e.code === 'blocked' })
        else if (e instanceof ApiError && e.status === 401) setBoot({ s: 'expired' })
        else setBoot({ s: 'error', msg: errorText(e, t) })
      })
    return () => ac.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick])

  useEffect(() => onAuthError((e) => setBoot(e.status === 401 ? { s: 'expired' } : { s: 'denied', blocked: e.code === 'blocked' })), [])

  const me = boot.s === 'ok' ? boot.me : null
  const nav = me ? allowed(me) : []
  const current: Route | null = me ? (isRoute(route) && nav.includes(route) ? route : nav[0] ?? null) : null
  useEffect(() => { if (current && route !== current) navigate(current, true) }, [current, route])
  useEffect(() => { window.scrollTo({ top: 0 }) }, [current])

  if (boot.s === 'noinit') return <Center icon="lock" title={t('gate.title')} text={t('gate.text')}><p className="text-xs text-secondary">{t('gate.hint')}</p><LangSwitch /></Center>
  if (boot.s === 'loading') return <div className="grid min-h-dvh place-items-center"><motion.div animate={{ opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1.8 }}><Logo className="size-20" /></motion.div></div>
  if (boot.s === 'expired') return <Center icon="clock" tone="bad" title={t('expired.title')} text={t('expired.text')}><Button variant="primary" onClick={() => tg()?.close()}>{t('expired.close')}</Button></Center>
  if (boot.s === 'denied') return <Center icon="ban" tone="bad" title={t('denied.title')} text={boot.blocked ? t('denied.blocked') : t('denied.text')}><LangSwitch /></Center>
  if (boot.s === 'error') return <Center icon="alert" tone="bad" title={t('boot.error')} text={boot.msg}><Button icon="refresh" onClick={() => { setBoot({ s: 'loading' }); setTick((n) => n + 1) }}>{t('common.retry')}</Button></Center>
  if (!me || !current) return <Center icon="ban" tone="bad" title={t('denied.title')} text={t('denied.text')} />

  const Page = PAGES[current]
  const label = (r: Route) => t(`nav.${r}` as Key)
  return (
    <AuthCtx.Provider value={me}>
      <div className="min-h-dvh md:pl-64">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-surface/80 p-4 backdrop-blur-xl md:flex">
          <div className="mb-8 flex items-center gap-3 px-2"><Logo className="size-10" /><div><div className="metal-text text-sm leading-tight font-bold tracking-wide">ISLOMBEK STUDIOS</div><div className="text-xs text-neon">{t('app.admin')}</div></div></div>
          <nav className="flex-1 space-y-1">
            {nav.map((r) => <NavItem key={r} r={r} active={r === current} label={label(r)} />)}
          </nav>
          <div className="space-y-3 border-t border-line pt-4">
            <LangSwitch />
            <div className="flex items-center gap-2.5 px-1"><div className="grid size-9 place-items-center rounded-full bg-neon/12 text-xs font-bold text-neon ring-1 ring-neon/30">{(me.first_name[0] ?? '?').toUpperCase()}</div>
              <div className="min-w-0"><div className="truncate text-sm font-medium">{me.full_name}</div><div className="text-xs text-secondary">{t(me.role === 'super' ? 'role.super' : 'role.limited')}</div></div></div>
          </div>
        </aside>

        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-bg/85 px-4 py-2.5 backdrop-blur-xl md:hidden">
          <div className="flex items-center gap-2.5"><Logo className="size-8" /><span className="metal-text text-sm font-bold tracking-wide">ISLOMBEK <span className="text-neon">ADMIN</span></span></div>
          <LangSwitch className="w-28" />
        </header>

        <AnimatePresence>
          {!online && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden bg-warn/15 text-warn">
              <div className="flex items-center gap-2 px-4 py-2 text-sm"><Icon name="wifioff" className="size-4" /><b>{t('state.offline')}</b><span className="hidden text-warn/80 sm:inline">· {t('state.offlineHint')}</span></div>
            </motion.div>
          )}
        </AnimatePresence>

        <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-28 md:px-8 md:pt-8 md:pb-10">
          <AnimatePresence mode="wait">
            <motion.div key={current} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              <Suspense fallback={<div className="grid place-items-center py-24 text-neon"><Spinner className="size-7" /></div>}><Page /></Suspense>
            </motion.div>
          </AnimatePresence>
        </main>

        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/90 pb-safe backdrop-blur-xl md:hidden" aria-label="Main">
          <div className="no-scrollbar flex overflow-x-auto px-1 pt-1">
            {nav.map((r) => {
              const on = r === current
              return (
                <a key={r} href={`#/${r}`} aria-current={on ? 'page' : undefined} className={cn('relative flex min-w-[68px] flex-1 flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10.5px] font-medium transition-colors', on ? 'text-neon' : 'text-secondary')}>
                  {on && <motion.span layoutId="bn" className="absolute inset-x-2 top-0 h-0.5 rounded-full bg-neon shadow-[0_0_10px_#00B7FF]" />}
                  <Icon name={ICONS[r]} className="size-5" /><span className="max-w-full truncate">{label(r)}</span>
                </a>
              )
            })}
          </div>
        </nav>
      </div>
    </AuthCtx.Provider>
  )
}

function NavItem({ r, active, label }: { r: Route; active: boolean; label: string }) {
  return (
    <a href={`#/${r}`} aria-current={active ? 'page' : undefined} className={cn('relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors', active ? 'text-white' : 'text-secondary hover:bg-white/5 hover:text-white')}>
      {active && <motion.span layoutId="side" className="absolute inset-0 rounded-xl border border-neon/30 bg-neon/10" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
      <Icon name={ICONS[r]} className={cn('relative size-[18px]', active && 'text-neon')} /><span className="relative">{label}</span>
    </a>
  )
}
