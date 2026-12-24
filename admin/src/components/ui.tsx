import { motion, type HTMLMotionProps } from 'framer-motion'
import { forwardRef, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { Icon, type IconName } from './Icon'
import { useI18n } from '../i18n'
import { haptic } from '../lib/telegram'

export function Spinner({ className = 'size-4' }: { className?: string }) {
  return (
    <svg className={cn('animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-neon text-[#031018] font-semibold shadow-[0_0_24px_rgb(0_183_255/0.28)] hover:brightness-110 disabled:shadow-none',
  secondary: 'bg-surface-2 text-white border border-line-strong hover:bg-surface-3',
  ghost: 'text-silver hover:bg-white/5 hover:text-white',
  danger: 'bg-bad/15 text-bad border border-bad/30 hover:bg-bad/25',
}

interface BtnProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: Variant
  size?: 'sm' | 'md'
  loading?: boolean
  icon?: IconName
  children?: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, className, children, disabled, onClick, ...rest },
  ref,
) {
  return (
    <motion.button
      ref={ref}
      whileTap={disabled || loading ? undefined : { scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 600, damping: 30 }}
      disabled={disabled || loading}
      onClick={(e) => {
        haptic('light')
        onClick?.(e)
      }}
      className={cn(
        'inline-flex select-none items-center justify-center gap-2 rounded-xl whitespace-nowrap transition-colors disabled:opacity-45',
        size === 'sm' ? 'h-9 px-3 text-[13px]' : 'h-11 px-4 text-sm',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner /> : icon ? <Icon name={icon} className="size-4" /> : null}
      {children}
    </motion.button>
  )
})

export function IconButton({ icon, label, className, ...rest }: { icon: IconName; label: string } & Omit<HTMLMotionProps<'button'>, 'children'>) {
  return (
    <motion.button whileTap={{ scale: 0.9 }} aria-label={label} title={label} className={cn('grid size-10 place-items-center rounded-xl text-silver transition-colors hover:bg-white/8 hover:text-white', className)} {...rest}>
      <Icon name={icon} />
    </motion.button>
  )
}

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & Omit<HTMLMotionProps<'div'>, 'children'>) {
  return (
    <motion.div className={cn('rounded-2xl border border-line bg-surface shadow-card', className)} {...rest}>
      {children}
    </motion.div>
  )
}

type Tone = 'neutral' | 'neon' | 'ok' | 'warn' | 'bad'
const TONES: Record<Tone, string> = {
  neutral: 'bg-white/6 text-silver ring-white/12',
  neon: 'bg-neon/12 text-neon ring-neon/30',
  ok: 'bg-ok/12 text-ok ring-ok/30',
  warn: 'bg-warn/12 text-warn ring-warn/30',
  bad: 'bg-bad/12 text-bad ring-bad/30',
}

export function Badge({ tone = 'neutral', children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset', TONES[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} />
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-3 md:mb-7">
      <div className="min-w-0">
        <h1 className="metal-text text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-secondary">{subtitle}</p>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </div>
  )
}

export function SectionTitle({ children, right, icon }: { children: ReactNode; right?: ReactNode; icon?: IconName }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-[13px] font-semibold tracking-wider text-silver uppercase">
        {icon && <Icon name={icon} className="size-4 text-neon" />}
        {children}
      </h2>
      {right}
    </div>
  )
}

export function EmptyState({ icon = 'inbox', title, hint }: { icon?: IconName; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="grid size-14 place-items-center rounded-2xl border border-line bg-surface-2 text-secondary">
        <Icon name={icon} className="size-6" />
      </div>
      <p className="font-medium text-silver">{title}</p>
      {hint && <p className="max-w-xs text-sm text-secondary">{hint}</p>}
    </div>
  )
}

export function ErrorState({ message, onRetry, compact }: { message: string; onRetry?: () => void; compact?: boolean }) {
  const { t } = useI18n()
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cn('flex flex-col items-center justify-center gap-3 text-center', compact ? 'px-4 py-8' : 'px-6 py-16')}>
      <div className="grid size-14 place-items-center rounded-2xl border border-bad/30 bg-bad/10 text-bad">
        <Icon name="alert" className="size-6" />
      </div>
      <p className="font-medium text-white">{t('state.error')}</p>
      <p className="max-w-sm text-sm text-secondary">{message}</p>
      {onRetry && (
        <Button size="sm" icon="refresh" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      )}
    </motion.div>
  )
}

export function Segmented<T extends string>({ value, onChange, options, className, layoutId }: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; count?: number }[]
  className?: string
  layoutId: string
}) {
  return (
    <div role="tablist" className={cn('no-scrollbar flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1', className)}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => {
              haptic('select')
              onChange(o.value)
            }}
            className={cn('relative flex h-9 shrink-0 items-center gap-2 rounded-lg px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors', active ? 'text-white' : 'text-secondary hover:text-silver')}
          >
            {active && <motion.span layoutId={layoutId} className="absolute inset-0 rounded-lg border border-neon/40 bg-neon/12 shadow-[0_0_18px_rgb(0_183_255/0.15)]" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
            <span className="relative">{o.label}</span>
            {o.count !== undefined && <span className={cn('relative rounded-md px-1.5 text-[11px] tabular-nums', active ? 'bg-neon/20 text-neon' : 'bg-white/6 text-secondary')}>{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-4 rounded-xl border border-line bg-surface-2 px-4 py-3 text-left">
      <span>
        <span className="block text-sm font-medium text-white">{label}</span>
        {hint && <span className="block text-xs text-secondary">{hint}</span>}
      </span>
      <span className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-neon' : 'bg-white/15')}>
        <motion.span animate={{ x: checked ? 22 : 2 }} transition={{ type: 'spring', stiffness: 600, damping: 32 }} className="absolute top-0.5 left-0 size-5 rounded-full bg-white shadow" />
      </span>
    </button>
  )
}

export function Pager({ page, pages, onChange, busy }: { page: number; pages: number; onChange: (p: number) => void; busy?: boolean }) {
  const { t } = useI18n()
  if (pages <= 1) return null
  return (
    <div className="mt-4 flex items-center justify-center gap-3">
      <IconButton icon="left" label={t('common.back')} disabled={page <= 1 || busy} onClick={() => onChange(page - 1)} className="border border-line bg-surface disabled:opacity-40" />
      <span className="min-w-20 text-center text-sm text-silver tabular-nums">{t('common.page', { p: page, n: pages })}</span>
      <IconButton icon="right" label="next" disabled={page >= pages || busy} onClick={() => onChange(page + 1)} className="border border-line bg-surface disabled:opacity-40" />
    </div>
  )
}

export function Avatar({ name, className, tone = 'neon' }: { name: string; className?: string; tone?: 'neon' | 'silver' }) {
  const ini = (name || '?').trim().split(/\s+/).slice(0, 2).map((s) => s[0]).join('').toUpperCase() || '?'
  return (
    <div className={cn('grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold', tone === 'neon' ? 'bg-neon/12 text-neon ring-1 ring-neon/30' : 'bg-white/8 text-silver ring-1 ring-white/15', className)}>
      {ini}
    </div>
  )
}

export const inputCls =
  'h-11 w-full rounded-xl border border-line-strong bg-surface-2 px-3.5 text-sm text-white placeholder:text-secondary/70 outline-none transition focus:border-neon/60 focus:ring-2 focus:ring-neon/20'
