import { motion } from 'framer-motion'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { useI18n } from '../i18n'
import { errorText } from '../lib/errors'
import { fmtNum } from '../lib/format'
import { openExternal } from '../lib/telegram'

const TONE = { ok: 'ok', bot_not_admin: 'warn', error: 'bad' } as const

export default function Channels() {
  const { t } = useI18n()
  const { data, error, loading, fetching, reload } = useApi((s) => api.channels(s), [], { poll: 60000 })
  return (
    <div>
      <PageHeader title={t('ch.title')} subtitle={t('ch.subtitle')} right={<Button size="sm" icon="refresh" loading={fetching && !!data} onClick={reload}>{t('common.refresh')}</Button>} />
      <p className="mb-4 text-xs text-secondary">{t('ch.readonly')}</p>
      {error && !data && <ErrorState message={errorText(error, t)} onRetry={reload} />}
      {loading && <div className="grid gap-3 md:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-36" />)}</div>}
      {data && data.items.length === 0 && <Card><EmptyState icon="hash" title={t('ch.empty')} /></Card>}
      {data && (
        <div className="grid gap-3 md:grid-cols-2">
          {data.items.map((c, i) => (
            <Card key={c.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-base font-semibold">{c.title || t('ch.unknown')}</div>
                  <div className="mt-0.5 truncate text-xs text-secondary">{c.username ? '@' + c.username : c.chat_id}</div>
                </div>
                <Badge tone={TONE[c.status]} dot>{t(`ch.${c.status}` as const)}</Badge>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-white/[.04] p-2.5"><div className="text-secondary">{t('ch.members')}</div><div className="mt-1 text-sm font-semibold tabular-nums">{fmtNum(c.members)}</div></div>
                <div className="rounded-xl bg-white/[.04] p-2.5"><div className="text-secondary">Bot</div><div className={`mt-1 text-sm font-semibold ${c.bot_is_admin ? 'text-ok' : 'text-warn'}`}>{c.bot_is_admin === null ? '—' : t(c.bot_is_admin ? 'ch.botAdmin' : 'ch.botNotAdmin')}</div></div>
                <div className="rounded-xl bg-white/[.04] p-2.5"><div className="text-secondary">&nbsp;</div><div className="mt-1 text-sm font-semibold">{t(c.is_mandatory ? 'ch.mandatory' : 'ch.optional')}</div></div>
              </div>
              {c.error && <p className="mt-3 flex items-start gap-2 text-xs text-bad"><Icon name="alert" className="mt-0.5 size-3.5 shrink-0" />{c.error}</p>}
              {c.url && <Button size="sm" className="mt-3" icon="link" onClick={() => openExternal(c.url!)}>{t('ch.open')}</Button>}
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
