import { motion } from 'framer-motion'
import { api } from '../api'
import { AreaChart, Bars } from '../components/charts'
import { Icon, type IconName } from '../components/Icon'
import { Card, ErrorState, PageHeader, Skeleton, SectionTitle, Badge, Button } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { useCountUp } from '../hooks/useCountUp'
import { useI18n } from '../i18n'
import { useMe } from '../lib/auth'
import { errorText } from '../lib/errors'
import { fmtNum, prettyKey } from '../lib/format'

function Stat({ icon, label, value, sub, i }: { icon: IconName; label: string; value: number; sub?: string; i: number }) {
  const v = useCountUp(value)
  return (
    <Card initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="relative overflow-hidden p-4">
      <div className="absolute -right-6 -top-6 size-24 rounded-full bg-neon/10 blur-2xl" />
      <div className="relative flex items-center justify-between"><span className="text-[12.5px] text-secondary">{label}</span><span className="grid size-8 place-items-center rounded-lg bg-neon/10 text-neon"><Icon name={icon} className="size-4" /></span></div>
      <div className="relative mt-2 text-3xl font-bold tabular-nums tracking-tight">{fmtNum(Math.round(v))}</div>
      {sub && <div className="relative mt-1 text-xs text-silver">{sub}</div>}
    </Card>
  )
}

export default function Dashboard() {
  const { t } = useI18n()
  const me = useMe()
  const { data: d, error, loading, reload } = useApi((s) => api.dashboard(s), [])
  const name = me.first_name || me.full_name
  return (
    <div>
      <PageHeader title={t('dash.hello', { name })} subtitle={t('dash.subtitle')} right={<Button size="sm" icon="refresh" onClick={reload}>{t('common.refresh')}</Button>} />
      {error && !d && <ErrorState message={errorText(error, t)} onRetry={reload} />}
      {loading && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-[104px]" />)}</div>}
      {d && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat i={0} icon="users" label={t('dash.users')} value={d.users_total} sub={t('dash.blocked', { n: d.users_blocked })} />
            <Stat i={1} icon="plus" label={t('dash.usersToday')} value={d.users_today} />
            <Stat i={2} icon="film" label={t('dash.movies')} value={d.movies_total} />
            <Stat i={3} icon="plus" label={t('dash.moviesToday')} value={d.movies_today} />
            <Stat i={4} icon="heart" label={t('dash.likes')} value={d.likes_total} />
            <Stat i={5} icon="inbox" label={t('dash.requests')} value={d.requests_total} sub={t('dash.newReq', { n: d.requests_new })} />
            <Stat i={6} icon="flame" label={t('dash.trending')} value={d.trending_count} />
            <Stat i={7} icon="activity" label={t('dash.active')} value={d.active_today} />
          </div>
          <div className="mt-8"><SectionTitle icon="trend">{t('dash.charts')}</SectionTitle></div>
          <div className="grid gap-3 md:grid-cols-2">
            {([['users', d.series.new_users, '#00B7FF'], ['likes', d.series.likes, '#C0C0C0'], ['movies', d.series.movies, '#2fd68a'], ['active', d.series.active_users, '#ffb547']] as const).map(([k, data, color], i) => (
              <Card key={k} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.07 }} className="p-4">
                <div className="mb-3 flex items-center justify-between"><span className="text-sm font-medium">{t(`dash.chart.${k}` as const)}</span><Badge tone="neutral">{t('dash.sum14')}: {data.reduce((a, b) => a + b.value, 0)}</Badge></div>
                <AreaChart data={data} color={color} />
              </Card>
            ))}
          </div>
          <div className="mt-6 grid gap-3 lg:grid-cols-3">
            <Card className="p-4"><SectionTitle icon="flame">{t('dash.trendingList')}</SectionTitle>
              {d.trending.length === 0 ? <p className="text-sm text-secondary">{t('common.empty')}</p> : <ul className="space-y-2">{d.trending.map((m) => (
                <li key={m.code} className="flex items-center justify-between gap-3 rounded-lg bg-white/[.03] px-3 py-2 text-sm"><span className="min-w-0 truncate">{m.title} <span className="text-secondary">{m.year}</span></span><span className="shrink-0 text-xs text-neon">♥ {m.likes_count}</span></li>))}</ul>}
            </Card>
            <Card className="p-4"><SectionTitle icon="heart">{t('dash.topLiked')}</SectionTitle>
              {d.top_liked.length === 0 ? <p className="text-sm text-secondary">{t('common.empty')}</p> : <Bars items={d.top_liked.map((m) => ({ label: m.title, value: m.likes_count }))} />}
            </Card>
            <Card className="p-4"><SectionTitle icon="hash">{t('dash.genres')}</SectionTitle>
              <Bars color="#C0C0C0" items={d.genres.slice(0, 8).map((g) => ({ label: prettyKey(g.key), value: g.count }))} />
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
