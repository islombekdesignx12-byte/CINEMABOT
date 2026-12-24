import { api } from '../api'
import { Icon, type IconName } from '../components/Icon'
import { Badge, Card, ErrorState, PageHeader, SectionTitle, Skeleton } from '../components/ui'
import { Bars } from '../components/charts'
import { useApi } from '../hooks/useApi'
import { useI18n } from '../i18n'
import { errorText } from '../lib/errors'
import { fmtBytes, fmtDate, fmtNum, fmtUptime } from '../lib/format'

const KV = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex justify-between gap-4 py-2 text-sm"><span className="text-secondary">{k}</span><span className="text-right text-silver">{v}</span></div>
const Flag = ({ ok, label }: { ok: boolean; label: string }) => (
  <div className="flex items-center justify-between gap-3 py-2 text-sm"><span className="text-silver">{label}</span><Badge tone={ok ? 'ok' : 'warn'} dot>{ok ? '✓' : '✗'}</Badge></div>
)
const Box = ({ icon, title, children }: { icon: IconName; title: string; children: React.ReactNode }) => (
  <Card className="p-4"><SectionTitle icon={icon}>{title}</SectionTitle><div className="divide-y divide-line">{children}</div></Card>
)

export default function Settings() {
  const { t, lang } = useI18n()
  const { data: d, error, loading, reload } = useApi((s) => api.settings(s), [], { poll: 30000 })
  const dur = (sec: number) => sec % 3600 === 0 && sec >= 3600 ? t('st.sec.hours', { n: sec / 3600 }) : sec >= 60 ? t('st.sec.mins', { n: Math.round(sec / 60) }) : t('st.sec.secs', { n: sec })
  return (
    <div>
      <PageHeader title={t('st.title')} subtitle={t('st.subtitle')} />
      {error && !d && <ErrorState message={errorText(error, t)} onRetry={reload} />}
      {loading && <div className="grid gap-3 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-52" />)}</div>}
      {d && (
        <div className="grid gap-3 md:grid-cols-2">
          <Box icon="server" title={t('st.server')}>
            <KV k={t('st.version')} v={d.server.version} />
            <KV k={t('st.python')} v={d.server.python} />
            <KV k={t('st.uptime')} v={fmtUptime(d.server.uptime_seconds, { d: t('unit.d'), h: t('unit.h'), m: t('unit.m'), s: t('unit.s') })} />
            {d.server.load_avg && <KV k={t('st.load')} v={d.server.load_avg.map((x) => x.toFixed(2)).join(' · ')} />}
            <KV k={t('st.tz')} v={d.server.timezone} />
            <KV k={t('st.disk')} v={`${fmtBytes(d.server.disk.used)} / ${fmtBytes(d.server.disk.total)} (${fmtBytes(d.server.disk.free)} ${t('st.diskFree')})`} />
          </Box>
          <Box icon="database" title={t('st.db')}>
            <KV k={t('st.journal')} v={<span className="flex items-center gap-2">{d.database.journal_mode}{d.database.journal_mode.toLowerCase() === 'wal' && <Badge tone="ok">{t('st.wal')}</Badge>}</span>} />
            <KV k={t('st.dbSize')} v={fmtBytes(d.database.size_bytes)} />
            <KV k={t('st.schema')} v={d.database.schema_version ?? '—'} />
            <div className="py-2"><div className="mb-2 text-sm text-secondary">{t('st.tables')}</div>
              <div className="flex flex-wrap gap-1.5">{Object.entries(d.database.tables).map(([k, v]) => <Badge key={k}>{k}: {fmtNum(v)}</Badge>)}</div></div>
          </Box>
          <Box icon="shield" title={t('st.security')}>
            <Flag ok={d.security.https} label={t('st.sec.https')} />
            <Flag ok={d.security.admin_checked_on_server} label={t('st.sec.admin')} />
            <Flag ok={!d.security.bot_token_exposed_to_frontend} label={t('st.sec.token')} />
            <Flag ok={!d.security.docs_enabled} label={t('st.sec.docs')} />
            <Flag ok={d.security.enforce_subscription} label={t('st.sec.sub')} />
            <Flag ok={d.security.bot_reachable} label={t('st.sec.bot')} />
            <KV k={t('st.sec.initdata')} v={dur(d.security.initdata_max_age)} />
            <KV k={t('st.sec.stream')} v={dur(d.security.stream_token_ttl)} />
            <KV k={t('st.sec.rlIp')} v={d.security.rate_limit_ip_per_min} />
            <KV k={t('st.sec.rlUser')} v={d.security.rate_limit_user_per_min} />
            <KV k={t('st.sec.cors')} v={d.security.cors_origins.length ? d.security.cors_origins.join(', ') : t('st.sec.none')} />
          </Box>
          <div className="space-y-3">
            <Box icon="bot" title={t('st.bot')}>
              {d.bot ? <><KV k={t('st.botName')} v={d.bot.name ?? '—'} /><KV k={t('st.botUser')} v={d.bot.username ? '@' + d.bot.username : '—'} /></> : <p className="py-2 text-sm text-warn">{t('st.botDown')}</p>}
            </Box>
            <Box icon="clock" title={t('st.backups')}>
              <KV k={t('st.backupCount')} v={d.backups.count} />
              {d.backups.latest ? <KV k={t('st.backupLatest')} v={fmtDate(d.backups.latest.at, lang)} /> : <p className="py-2 text-sm text-warn">{t('st.backupNone')}</p>}
            </Box>
            <Card className="p-4"><SectionTitle icon="globe">{t('st.langs')}</SectionTitle>
              <Bars color="#C0C0C0" items={Object.entries(d.languages).map(([k, v]) => ({ label: k.toUpperCase(), value: v }))} /></Card>
          </div>
        </div>
      )}
    </div>
  )
}
