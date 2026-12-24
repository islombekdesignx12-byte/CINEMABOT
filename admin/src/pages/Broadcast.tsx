import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api, type Broadcast as BC, type BroadcastStatus } from '../api'
import { Icon } from '../components/Icon'
import { Modal, useToast } from '../components/overlay'
import { Badge, Button, Card, ErrorState, PageHeader, SectionTitle, Skeleton, Switch, inputCls } from '../components/ui'
import { useApi } from '../hooks/useApi'
import { useI18n, type Key } from '../i18n'
import { errorText } from '../lib/errors'
import { fmtDate, fmtNum } from '../lib/format'

const TONE: Record<BroadcastStatus, 'neutral' | 'neon' | 'ok' | 'warn' | 'bad'> = { draft: 'neutral', running: 'neon', done: 'ok', cancelled: 'warn', failed: 'bad', interrupted: 'warn' }
const BTN_RE = /^(https?|tg):\/\/\S+$/i
const stKey = (s: BroadcastStatus) => `bc.status.${s}` as Key

function Preview({ text, html, photo, buttons }: { text: string; html: boolean; photo: string | null; buttons: { text: string; url: string }[] }) {
  const { t } = useI18n()
  const safe = useMemo(() => {
    const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    if (!html) return esc
    // Only Telegram-supported inline tags are rendered in the preview.
    return esc.replace(/&lt;(\/?)(b|i|u|s|code|pre)&gt;/gi, '<$1$2>').replace(/&lt;a href=(?:&quot;|")?(https?:\/\/[^\s"&]+)(?:&quot;|")?&gt;/gi, '<a href="#" class="text-neon underline">').replace(/&lt;\/a&gt;/gi, '</a>')
  }, [text, html])
  return (
    <div className="mx-auto w-full max-w-[340px] overflow-hidden rounded-2xl rounded-bl-md border border-line bg-surface-2">
      {photo && <img src={photo} alt="" className="max-h-56 w-full object-cover" />}
      <div className="px-3.5 py-3 text-[14px] leading-snug whitespace-pre-wrap break-words" {...(text ? { dangerouslySetInnerHTML: { __html: safe } } : { children: <span className="text-secondary">{t('bc.previewEmpty')}</span> })} />
      {buttons.filter((b) => b.text).length > 0 && (
        <div className="space-y-1 border-t border-line p-1.5">{buttons.filter((b) => b.text).map((b, i) => <div key={i} className="rounded-lg bg-white/8 py-2 text-center text-[13px] text-neon">{b.text}</div>)}</div>
      )}
    </div>
  )
}

function Compose({ onCreated }: { onCreated: (b: BC) => void }) {
  const { t } = useI18n()
  const toast = useToast()
  const [text, setText] = useState('')
  const [html, setHtml] = useState(false)
  const [buttons, setButtons] = useState<{ text: string; url: string }[]>([])
  const [file, setFile] = useState<File | null>(null)
  const [photoErr, setPhotoErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  const limit = file ? 1024 : 4096

  const pick = (f: File | undefined) => {
    setPhotoErr(null)
    if (!f) return
    if (!/^image\/(jpeg|png)$/.test(f.type)) return setPhotoErr(t('bc.v.photoType'))
    if (f.size > 5 * 1024 * 1024) return setPhotoErr(t('bc.v.photoSize'))
    setFile(f)
  }
  const errs: string[] = []
  if (!text.trim()) errs.push(t('bc.v.text'))
  else if (text.length > limit) errs.push(t('bc.v.len', { n: limit }))
  if (buttons.some((b) => !b.text.trim() || b.text.length > 64 || !BTN_RE.test(b.url.trim()))) errs.push(t('bc.v.btn'))

  const submit = async () => {
    setTried(true)
    if (errs.length) return
    setBusy(true)
    try {
      const f = new FormData()
      f.set('text', text.trim()); f.set('parse_html', html ? 'true' : 'false'); f.set('buttons', JSON.stringify(buttons.map((b) => ({ text: b.text.trim(), url: b.url.trim() }))))
      if (file) f.set('photo', file)
      onCreated(await api.createBroadcast(f))
    } catch (e) { toast(errorText(e, t), 'bad') } finally { setBusy(false) }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <Card className="space-y-5 p-4 md:p-5">
        <div>
          <label className="mb-2 block text-sm font-medium" htmlFor="bc-text">{t('bc.text')}</label>
          <textarea id="bc-text" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('bc.textPh')} rows={7} maxLength={4096}
            className={inputCls + ' h-auto resize-y py-3 leading-relaxed'} />
          <div className={`mt-1 text-right text-xs tabular-nums ${text.length > limit ? 'text-bad' : 'text-secondary'}`}>{text.length} / {limit}</div>
        </div>
        <Switch checked={html} onChange={setHtml} label={t('bc.html')} hint={t('bc.htmlHint')} />
        <div>
          <div className="mb-2 text-sm font-medium">{t('bc.photo')}</div>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
          {file && url ? (
            <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-2.5">
              <img src={url} alt="" className="size-14 rounded-lg object-cover" />
              <div className="min-w-0 flex-1 truncate text-sm">{file.name}</div>
              <Button size="sm" variant="ghost" icon="trash" onClick={() => setFile(null)}>{t('bc.photoRemove')}</Button>
            </div>
          ) : (
            <button type="button" onClick={() => fileRef.current?.click()} className="flex w-full items-center gap-3 rounded-xl border border-dashed border-line-strong px-4 py-4 text-left text-sm text-silver transition-colors hover:border-neon/50 hover:bg-neon/5">
              <Icon name="image" className="size-5 text-neon" /><span>{t('bc.photoPick')}<span className="block text-xs text-secondary">{t('bc.photoHint')}</span></span>
            </button>
          )}
          {photoErr && <p className="mt-1.5 text-xs text-bad">{photoErr}</p>}
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between"><span className="text-sm font-medium">{t('bc.buttons')}</span><span className="text-xs text-secondary">{t('bc.buttonsHint')}</span></div>
          <div className="space-y-2">
            {buttons.map((b, i) => (
              <div key={i} className="flex flex-col gap-2 sm:flex-row">
                <input className={inputCls} placeholder={t('bc.btnText')} maxLength={64} value={b.text} onChange={(e) => setButtons(buttons.map((x, j) => j === i ? { ...x, text: e.target.value } : x))} />
                <input className={inputCls} placeholder={t('bc.btnUrl')} inputMode="url" value={b.url} onChange={(e) => setButtons(buttons.map((x, j) => j === i ? { ...x, url: e.target.value } : x))} />
                <Button variant="ghost" icon="trash" aria-label="remove" onClick={() => setButtons(buttons.filter((_, j) => j !== i))} />
              </div>
            ))}
            {buttons.length < 3 && <Button size="sm" icon="plus" onClick={() => setButtons([...buttons, { text: '', url: '' }])}>{t('bc.addButton')}</Button>}
          </div>
        </div>
        {tried && errs.length > 0 && <ul className="space-y-1 rounded-xl border border-bad/30 bg-bad/10 p-3 text-xs text-bad">{errs.map((e) => <li key={e}>• {e}</li>)}</ul>}
        <Button variant="primary" className="w-full" icon="send" loading={busy} onClick={() => void submit()}>{t('bc.createDraft')}</Button>
      </Card>
      <div className="lg:sticky lg:top-6 lg:self-start">
        <SectionTitle icon="eye">{t('bc.preview')}</SectionTitle>
        <Preview text={text} html={html} photo={url} buttons={buttons} />
      </div>
    </div>
  )
}

function Draft({ b, onChange, onDiscard }: { b: BC; onChange: (b: BC) => void; onDiscard: () => void }) {
  const { t } = useI18n()
  const toast = useToast()
  const [testing, setTesting] = useState(false)
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const [ack, setAck] = useState(false)
  const [busy, setBusy] = useState(false)
  const close = () => { if (!busy) { setStep(0); setAck(false) } }

  const test = async () => {
    setTesting(true)
    try { await api.testBroadcast(b.id); toast(t('bc.testSent')) } catch (e) { toast(errorText(e, t), 'bad') } finally { setTesting(false) }
  }
  const go = async () => {
    setBusy(true)
    try { const nb = await api.confirmBroadcast(b.id); setStep(0); onChange(nb) } catch (e) { toast(errorText(e, t), 'bad') } finally { setBusy(false) }
  }
  const discard = async () => {
    try { await api.cancelBroadcast(b.id) } catch { /* draft may already be gone */ }
    onDiscard()
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <Card className="space-y-4 p-4 md:p-5">
        <div className="flex items-center gap-2"><Icon name="check" className="size-5 text-ok" /><h2 className="text-lg font-semibold">{t('bc.draftTitle')}</h2></div>
        <div className="rounded-xl border border-neon/25 bg-neon/8 p-4">
          <div className="text-xs text-secondary">{t('bc.audience')}</div>
          <div className="mt-1 text-3xl font-bold tabular-nums text-neon">{fmtNum(b.total)}</div>
          <div className="text-xs text-silver">{t('bc.audienceHint')}</div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button icon="eye" loading={testing} onClick={() => void test()}>{t('bc.sendTest')}</Button>
          <Button variant="primary" icon="send" disabled={b.total === 0} onClick={() => setStep(1)}>{t('bc.send')}</Button>
          <Button variant="ghost" onClick={() => void discard()}>{t('bc.discard')}</Button>
        </div>
      </Card>
      <Preview text={b.text} html={b.parse_html} photo={null} buttons={b.buttons} />

      <Modal open={step === 1} onClose={close} title={t('bc.step1.title')} footer={<><Button onClick={close}>{t('common.cancel')}</Button><Button variant="primary" onClick={() => setStep(2)}>{t('bc.step1.next')}</Button></>}>
        <p className="text-sm text-silver">{t('bc.step1.text', { n: fmtNum(b.total) })}</p>
      </Modal>
      <Modal open={step === 2} onClose={close} title={t('bc.step2.title')} footer={<><Button onClick={close} disabled={busy}>{t('common.cancel')}</Button><Button variant="danger" disabled={!ack} loading={busy} onClick={() => void go()}>{t('bc.step2.go')}</Button></>}>
        <label className="flex cursor-pointer items-start gap-3 text-sm text-silver">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 size-5 accent-[#00B7FF]" />
          <span>{t('bc.step2.check', { n: fmtNum(b.total) })}</span>
        </label>
      </Modal>
    </div>
  )
}

function Progress({ b, onChange, onNew }: { b: BC; onChange: (b: BC) => void; onNew: () => void }) {
  const { t, lang } = useI18n()
  const toast = useToast()
  const [cancelling, setCancelling] = useState(false)
  const running = b.status === 'running'
  useEffect(() => {
    if (!running) return
    let alive = true
    const id = window.setInterval(() => { api.broadcast(b.id).then((nb) => alive && onChange(nb)).catch(() => undefined) }, 1500)
    return () => { alive = false; window.clearInterval(id) }
  }, [running, b.id, onChange])
  const cancel = async () => {
    setCancelling(true)
    try { onChange(await api.cancelBroadcast(b.id)) } catch (e) { toast(errorText(e, t), 'bad') } finally { setCancelling(false) }
  }
  const title = { running: t('bc.running'), done: t('bc.done'), cancelled: t('bc.cancelled'), failed: t('bc.failedAll'), interrupted: t('bc.interrupted'), draft: t('bc.draftTitle') }[b.status]
  const pct = Math.round(b.progress * 100)
  return (
    <Card className="mx-auto max-w-2xl space-y-5 p-5">
      <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">{title}</h2><Badge tone={TONE[b.status]} dot>{t(stKey(b.status))}</Badge></div>
      <div>
        <div className="mb-2 flex justify-between text-sm"><span className="text-secondary">{t('bc.progress')}</span><span className="font-semibold tabular-nums">{pct}% · {fmtNum(b.processed)} / {fmtNum(b.total)}</span></div>
        <div className="h-3 overflow-hidden rounded-full bg-white/8">
          <motion.div className={`h-full rounded-full bg-neon shadow-[0_0_14px_rgb(0_183_255/0.6)] ${running ? 'bg-[length:28px_28px] [background-image:repeating-linear-gradient(135deg,rgb(255_255_255/.18)_0_8px,transparent_8px_16px)] animate-stripe' : ''}`} initial={false} animate={{ width: `${pct}%` }} transition={{ duration: 0.5 }} />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        {([['bc.sent', b.sent, 'text-ok'], ['bc.failed', b.failed, 'text-bad'], ['bc.blocked', b.blocked, 'text-warn']] as const).map(([k, v, c]) => (
          <div key={k} className="rounded-xl bg-white/[.04] p-3"><div className="text-xs text-secondary">{t(k)}</div><div className={`mt-1 text-xl font-bold tabular-nums ${c}`}>{fmtNum(v)}</div></div>
        ))}
      </div>
      <div className="text-xs text-secondary">{fmtDate(b.started_at ?? b.created_at, lang)}{b.finished_at ? ` → ${fmtDate(b.finished_at, lang)}` : ''}</div>
      <div className="flex gap-2">
        {running && <Button variant="danger" icon="ban" loading={cancelling} onClick={() => void cancel()}>{t('bc.cancelRun')}</Button>}
        {!running && <Button variant="primary" icon="plus" onClick={onNew}>{t('bc.newOne')}</Button>}
      </div>
    </Card>
  )
}

export default function Broadcast() {
  const { t, lang } = useI18n()
  const [cur, setCur] = useState<BC | null>(null)
  const { data, error, loading, reload } = useApi((s) => api.broadcasts(s), [])
  // Resume a running broadcast after a page reload.
  const resumed = useRef(false)
  useEffect(() => {
    if (resumed.current || !data) return
    resumed.current = true
    const r = data.items.find((x) => x.status === 'running')
    if (r) setCur(r)
  }, [data])
  const back = () => { setCur(null); reload() }
  const onChange = useMemo(() => (b: BC) => setCur(b), [])

  return (
    <div>
      <PageHeader title={t('bc.title')} subtitle={t('bc.subtitle')} />
      <AnimatePresence mode="wait">
        <motion.div key={cur ? cur.status === 'draft' ? 'draft' : 'prog' : 'compose'} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          {!cur && <Compose onCreated={setCur} />}
          {cur?.status === 'draft' && <Draft b={cur} onChange={setCur} onDiscard={back} />}
          {cur && cur.status !== 'draft' && <Progress b={cur} onChange={onChange} onNew={back} />}
        </motion.div>
      </AnimatePresence>
      {!cur && (
        <div className="mt-8">
          <SectionTitle icon="clock">{t('bc.history')}</SectionTitle>
          {error && !data && <ErrorState compact message={errorText(error, t)} onRetry={reload} />}
          {loading && <Skeleton className="h-24" />}
          {data && (data.items.filter((x) => x.status !== 'draft').length === 0 ? <p className="text-sm text-secondary">{t('bc.historyEmpty')}</p> : (
            <Card><ul className="divide-y divide-line">
              {data.items.filter((x) => x.status !== 'draft').map((h) => (
                <li key={h.id}><button onClick={() => setCur(h)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-white/[.03]">
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{h.text}</div>
                    <div className="mt-0.5 text-xs text-secondary">{fmtDate(h.created_at, lang)} · ✓ {fmtNum(h.sent)} / {fmtNum(h.total)}{h.has_photo ? ` · ${t('bc.withPhoto')}` : ''}</div></div>
                  <Badge tone={TONE[h.status]} dot>{t(stKey(h.status))}</Badge>
                </button></li>
              ))}
            </ul></Card>
          ))}
        </div>
      )}
    </div>
  )
}
