import { motion } from 'framer-motion'
import { useState } from 'react'
import { api, REQUEST_STATUSES, type AdminRequest, type RequestStatus } from '../api'
import { Icon } from '../components/Icon'
import { Modal, useToast } from '../components/overlay'
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, PageHeader, Pager, Segmented, Skeleton } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { useI18n } from '../i18n'
import { isSuper, useMe } from '../lib/auth'
import { errorText } from '../lib/errors'
import { fmtDate } from '../lib/format'

const SIZE = 20
const TONE = { new: 'neon', in_progress: 'warn', done: 'ok', rejected: 'bad' } as const

export default function Requests() {
  const { t, lang } = useI18n()
  const me = useMe()
  const toast = useToast()
  const [status, setStatus] = useState<RequestStatus | 'all'>('all')
  const [page, setPage] = useState(1)
  const [sel, setSel] = useState<AdminRequest | null>(null)
  const [busy, setBusy] = useState<RequestStatus | null>(null)
  const { data, error, loading, fetching, reload } = useApi((s) => api.requests({ status: status === 'all' ? undefined : status, page, page_size: SIZE }, s), [status, page])
  const nm = (r: AdminRequest) => r.full_name || (r.username ? '@' + r.username : String(r.user_id))
  const total = data ? REQUEST_STATUSES.reduce((a, k) => a + (data.counts[k] ?? 0), 0) : undefined

  const change = async (st: RequestStatus) => {
    if (!sel) return
    setBusy(st)
    try {
      const upd = await api.setRequestStatus(sel.id, st)
      setSel({ ...sel, ...upd })
      toast(t('req.statusChanged'))
      reload()
    } catch (e) { toast(errorText(e, t), 'bad') } finally { setBusy(null) }
  }

  return (
    <div>
      <PageHeader title={t('req.title')} subtitle={t('req.subtitle')} />
      {!isSuper(me) && <div className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-silver"><Icon name="eye" className="size-4 text-neon" />{t('req.readonlyNote')}</div>}
      <Segmented layoutId="req-seg" className="mb-4" value={status} onChange={(v) => { setStatus(v); setPage(1) }}
        options={[{ value: 'all', label: t('req.all'), count: total }, ...REQUEST_STATUSES.map((k) => ({ value: k, label: t(`req.status.${k}` as const), count: data?.counts[k] }))]} />
      {error && !data && <ErrorState message={errorText(error, t)} onRetry={reload} />}
      {loading && <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-[68px]" />)}</div>}
      {data && data.items.length === 0 && <Card><EmptyState icon="inbox" title={t('req.empty')} /></Card>}
      {data && data.items.length > 0 && (
        <Card className={fetching ? 'opacity-70 transition-opacity' : 'transition-opacity'}>
          <ul className="divide-y divide-line">
            {data.items.map((r, i) => (
              <motion.li key={r.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.02 }}>
                <button onClick={() => setSel(r)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[.03]">
                  <Avatar name={nm(r)} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{r.movie_name}</div>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-secondary"><span>{nm(r)}</span><span>#{r.id}</span><span>{fmtDate(r.created_at, lang)}</span></div>
                  </div>
                  <Badge tone={TONE[r.status]} dot>{t(`req.status.${r.status}` as const)}</Badge>
                </button>
              </motion.li>
            ))}
          </ul>
        </Card>
      )}
      {data && <Pager page={page} pages={Math.max(1, Math.ceil(data.total / SIZE))} onChange={setPage} busy={fetching} />}

      <Modal open={!!sel} onClose={() => setSel(null)} title={sel ? `${t('req.detail')} #${sel.id}` : ''} footer={<Button onClick={() => setSel(null)}>{t('common.close')}</Button>}>
        {sel && (
          <div className="space-y-4">
            <dl className="space-y-3 text-sm">
              <Row k={t('req.movie')} v={sel.movie_name} strong />
              <Row k={t('req.from')} v={`${nm(sel)} · ${sel.user_id}`} />
              <Row k={t('req.created')} v={fmtDate(sel.created_at, lang)} />
              <Row k={t('req.updated')} v={fmtDate(sel.updated_at, lang)} />
              {sel.handled_by && <Row k={t('req.handledBy')} v={String(sel.handled_by)} />}
            </dl>
            <div>
              <div className="mb-2 text-xs font-semibold tracking-wider text-secondary uppercase">{t('req.changeStatus')}</div>
              {isSuper(me) ? (
                <div className="grid grid-cols-2 gap-2">
                  {REQUEST_STATUSES.map((k) => (
                    <Button key={k} size="sm" variant={sel.status === k ? 'primary' : 'secondary'} loading={busy === k} disabled={!!busy || sel.status === k} onClick={() => void change(k)}>{t(`req.status.${k}` as const)}</Button>
                  ))}
                </div>
              ) : <p className="text-sm text-secondary">{t('req.readonlyNote')}</p>}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
const Row = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => (
  <div className="flex justify-between gap-4"><dt className="shrink-0 text-secondary">{k}</dt><dd className={strong ? 'text-right font-semibold' : 'text-right text-silver'}>{v}</dd></div>
)
