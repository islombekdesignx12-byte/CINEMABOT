import { motion } from 'framer-motion';
import { useState } from 'react';
import * as API from '../api';
import { Logo } from '../components/Logo';
import { Icon, Pressable, Spinner } from '../components/ui';
import { useApp } from '../hooks/useApp';
import { haptic, openTgLink } from '../lib/tg';

/** Same rule as the bot: must join the mandatory channels first. */
export function Gate() {
  const { gate, setGate, t, toast, refreshMe, reload } = useApp();
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setBusy(true);
    try {
      const r = await API.checkSubscription();
      if (r.ok) { haptic.success(); toast(t('gate.ok'), 'success'); setGate(null); await refreshMe(); reload(); }
      else { haptic.error(); setGate(r.missing); toast(t('gate.notYet'), 'error'); }
    } catch { toast(t('err.network'), 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="scroll-y fixed inset-0 z-[60] bg-bg px-6" style={{ paddingTop: 'calc(var(--sat) + 40px)', paddingBottom: 'calc(var(--sab) + 24px)' }}>
      <div className="mx-auto flex max-w-[420px] flex-col items-center text-center">
        <Logo size={88} />
        <h1 className="silver-text mt-6 text-[24px] font-extrabold">{t('gate.title')}</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-mute">{t('gate.desc')}</p>
        <div className="mt-7 w-full space-y-2.5">
          {(gate ?? []).map((c, i) => (
            <motion.div key={String(c.chat_id)} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3.5 text-left">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-neon/15 text-neon"><Icon name="send" /></span>
              <div className="min-w-0 flex-1"><div className="line-clamp-1 text-[14.5px] font-bold">{c.title || String(c.chat_id)}</div><div className="line-clamp-1 text-[12px] text-mute">{typeof c.chat_id === 'string' && c.chat_id.startsWith('@') ? c.chat_id : ''}</div></div>
              {c.url && <Pressable onClick={() => openTgLink(c.url!)} className="btn-neon rounded-full px-4 py-2 text-[12.5px]">{t('gate.join')}</Pressable>}
            </motion.div>
          ))}
        </div>
        <Pressable onClick={() => void check()} disabled={busy} className="btn-ghost mt-6 w-full rounded-2xl py-3.5 text-[15px] font-semibold border-neon/50">{busy ? <><Spinner size={18} />{t('gate.checking')}</> : <><Icon name="check" size={18} />{t('gate.check')}</>}</Pressable>
      </div>
    </div>
  );
}
