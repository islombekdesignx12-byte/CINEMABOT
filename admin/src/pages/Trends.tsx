import { motion } from 'framer-motion'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { Badge, Card, EmptyState, ErrorState, PageHeader, SectionTitle, Skeleton } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { useI18n } from '../i18n'
import { errorText } from '../lib/errors'
import { fmtDate, fmtNum, prettyKey } from '../lib/format'

export default function Trends() {
  const { t, lang } = useI18n()
  const { data, error, loading, reload } = useApi((s) => api.trends(s), [])
  const stats = data && [
    [t('tr.stat.trending'), data.stats.trending], [t('tr.stat.total'), data.stats.total_movies], [t('tr.stat.add'), data.stats.pending_add],
    [t('tr.stat.remove'), data.stats.pending_remove], [t('tr.stat.likes'), data.stats.likes_in_trending],
  ] as const
  return (
    <div>
      <PageHeader title={t('tr.title')} subtitle={t('tr.subtitle')} />
      {error && !data && <ErrorState message={errorText(error, t)} onRetry={reload} />}
      {loading && <Skeleton className="h-64" />}
      {data && stats && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {stats.map(([k, v], i) => (
              <Card key={k} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="p-3.5"><div className="text-xs text-secondary">{k}</div><div className="mt-1 text-2xl font-bold tabular-nums">{fmtNum(v)}</div></Card>
            ))}
          </div>
          <div className="mt-7"><SectionTitle icon="flame">{t('tr.list')}</SectionTitle></div>
          <Card>
            {data.items.length === 0 ? <EmptyState icon="flame" title={t('tr.empty')} /> : (
              <ul className="divide-y divide-line">
                {data.items.map((m, i) => (
                  <motion.li key={m.code} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.02 }} className="flex items-center gap-3 px-4 py-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-neon/10 text-sm font-semibold text-neon tabular-nums">{i + 1}</span>
                    <div className="min-w-0 flex-1"><div className="truncate font-medium">{m.title} <span className="text-secondary">{m.year}</span></div>
                      <div className="text-xs text-secondary">{m.genre ? prettyKey(m.genre) : ''}{m.rating ? ` · ★ ${m.rating}` : ''}</div></div>
                    <span className="shrink-0 text-sm text-neon">♥ {m.likes_count}</span>
                  </motion.li>
                ))}
              </ul>
            )}
          </Card>
          <div className="mt-7"><SectionTitle icon="clock">{t('tr.pending')}</SectionTitle></div>
          <Card>
            {data.pending_requests.length === 0 ? <p className="px-4 py-8 text-center text-sm text-secondary">{t('tr.pendingEmpty')}</p> : (
              <ul className="divide-y divide-line">
                {data.pending_requests.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                    <Icon name={p.action === 'add' ? 'plus' : 'trash'} className="size-4 shrink-0 text-silver" />
                    <div className="min-w-0 flex-1"><div className="truncate font-medium">{p.title ?? `#${p.movie_code}`}</div>
                      <div className="text-xs text-secondary">{t('tr.by')}: {p.full_name || (p.username ? '@' + p.username : p.requested_by)} · {fmtDate(p.created_at, lang)}</div></div>
                    <Badge tone={p.action === 'add' ? 'ok' : 'warn'}>{p.action === 'add' ? t('tr.action.add') : t('tr.action.remove')}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
