import { motion } from 'framer-motion'
import { useState } from 'react'
import { api, type AdminUser, type UserStatus } from '../api'
import { Modal, useToast } from '../components/overlay'
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, PageHeader, Pager, Segmented, Skeleton, inputCls } from '../components/ui'
import { Icon } from '../components/Icon'
import { useApi } from '../hooks/useApi'
import { useDebounce } from '../hooks/useDebounce'
import { useI18n } from '../i18n'
import { errorText } from '../lib/errors'
import { fmtDate } from '../lib/format'

const SIZE = 20
export default function Users() {
  const { t, lang } = useI18n()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<UserStatus>('all')
  const [page, setPage] = useState(1)
  const dq = useDebounce(q.trim(), 300)
  const [target, setTarget] = useState<AdminUser | null>(null)
  const [busy, setBusy] = useState(false)
  const { data, error, loading, fetching, reload } = useApi((s) => api.users({ q: dq, status, page, page_size: SIZE }, s), [dq, status, page])

  const confirm = async () => {
    if (!target) return
    setBusy(true)
    try {
      if (target.is_blocked) await api.unblockUser(target.user_id); else await api.blockUser(target.user_id)
      toast(t(target.is_blocked ? 'users.unblockedOk' : 'users.blockedOk'))
      setTarget(null); reload()
    } catch (e) { toast(errorText(e, t), 'bad') } finally { setBusy(false) }
  }
  const nm = (u: AdminUser) => u.full_name || (u.username ? '@' + u.username : t('users.noName'))

  return (
    <div>
      <PageHeader title={t('users.title')} subtitle={data ? t('users.total', { n: data.total }) : undefined} />
      <div className="mb-4 flex flex-col gap-3 md:flex-row">
        <div className="relative flex-1"><Icon name="search" className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary" /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder={t('users.search')} className={inputCls + ' pl-10'} maxLength={64} /></div>
        <Segmented layoutId="users-seg" value={status} onChange={(v) => { setStatus(v); setPage(1) }} options={[{ value: 'all', label: t('users.filter.all') }, { value: 'active', label: t('users.filter.active') }, { value: 'blocked', label: t('users.filter.blocked') }]} />
      </div>
      {error && !data && <ErrorState message={errorText(error, t)} onRetry={reload} />}
      {loading && <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[68px]" />)}</div>}
      {data && data.items.length === 0 && <Card><EmptyState icon="users" title={t('users.empty')} /></Card>}
      {data && data.items.length > 0 && (
        <Card className={fetching ? 'opacity-70 transition-opacity' : 'transition-opacity'}>
          <ul className="divide-y divide-line">
            {data.items.map((u, i) => (
              <motion.li key={u.user_id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.02 }} className="flex items-center gap-3 px-4 py-3">
                <Avatar name={nm(u)} tone={u.is_blocked ? 'silver' : 'neon'} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="truncate font-medium">{nm(u)}</span><Badge tone={u.is_blocked ? 'bad' : 'ok'} dot>{t(u.is_blocked ? 'users.status.blocked' : 'users.status.active')}</Badge></div>
                  <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-secondary"><span className="tabular-nums">{u.user_id}</span>{u.username && <span>@{u.username}</span>}<span className="uppercase">{u.language ?? '—'}</span><span>{fmtDate(u.created_at, lang)}</span></div>
                </div>
                <Button size="sm" variant={u.is_blocked ? 'secondary' : 'danger'} icon={u.is_blocked ? 'check' : 'ban'} onClick={() => setTarget(u)}><span className="hidden sm:inline">{t(u.is_blocked ? 'users.unblock' : 'users.block')}</span></Button>
              </motion.li>
            ))}
          </ul>
        </Card>
      )}
      {data && <Pager page={page} pages={Math.max(1, Math.ceil(data.total / SIZE))} onChange={setPage} busy={fetching} />}
      <Modal open={!!target} onClose={() => !busy && setTarget(null)} title={target ? t(target.is_blocked ? 'users.confirmUnblock' : 'users.confirmBlock') : ''}
        footer={<><Button onClick={() => setTarget(null)} disabled={busy}>{t('common.cancel')}</Button><Button variant={target?.is_blocked ? 'primary' : 'danger'} loading={busy} onClick={() => void confirm()}>{t('common.confirm')}</Button></>}>
        {target && <p className="text-sm text-silver">{t(target.is_blocked ? 'users.confirmUnblockText' : 'users.confirmBlockText', { name: nm(target) })}</p>}
      </Modal>
    </div>
  )
}
