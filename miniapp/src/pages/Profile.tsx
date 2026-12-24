import { motion } from 'framer-motion';
import { useState } from 'react';
import { LANGS, type Lang } from '../api';
import { Icon, Pressable } from '../components/ui';
import { useApp } from '../hooks/useApp';
import { translate } from '../i18n';
import { fmtDate, initials } from '../lib/format';
import { haptic, tgUser } from '../lib/tg';

const LANG_NAME: Record<Lang, string> = { uz: 'O‘zbekcha', ru: 'Русский', en: 'English' };
const FLAG: Record<Lang, string> = { uz: '🇺🇿', ru: '🇷🇺', en: '🇬🇧' };

export function Profile() {
  const { me, t, lang, setLang, toast } = useApp();
  const [imgBad, setImgBad] = useState(false);
  const tu = tgUser();
  const name = me?.full_name || [tu?.first_name, tu?.last_name].filter(Boolean).join(' ') || '—';
  const photo = me?.photo_url || tu?.photo_url;
  const username = me?.username || tu?.username;

  return (
    <div className="px-4 pb-8" style={{ paddingTop: 'calc(var(--sat) + 14px)' }}>
      <h1 className="silver-text mb-5 text-[26px] font-extrabold tracking-tight">{t('profile.title')}</h1>
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-3xl border border-line bg-surface p-5">
        <div aria-hidden className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-neon/20 blur-3xl" />
        <div className="relative flex items-center gap-4">
          <div className="grid h-[72px] w-[72px] shrink-0 place-items-center overflow-hidden rounded-full border-2 border-neon/60 bg-surface-2 text-xl font-extrabold text-silver neon-ring">
            {photo && !imgBad ? <img src={photo} alt="" onError={() => setImgBad(true)} className="h-full w-full object-cover" /> : initials(name)}
          </div>
          <div className="min-w-0">
            <div className="line-clamp-1 text-[19px] font-extrabold">{name}</div>
            {username && <div className="text-[13.5px] text-neon">@{username}</div>}
            {me?.role && <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-neon/15 px-2.5 py-0.5 text-[11px] font-bold text-neon"><Icon name="shield" size={12} />{t(`profile.role.${me.role}` as const)}</span>}
          </div>
        </div>
        <div className="relative mt-5 grid grid-cols-2 gap-2.5">
          <Stat label={t('profile.favorites')} value={me?.stats.favorites ?? 0} />
          <Stat label={t('profile.requests')} value={me?.stats.requests ?? 0} />
        </div>
      </motion.div>

      <div className="mt-3 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface">
        <Row label={t('profile.id')} value={String(me?.user_id ?? tu?.id ?? '—')} mono />
        <Row label={t('profile.username')} value={username ? `@${username}` : '—'} />
        <Row label={t('profile.language')} value={`${FLAG[lang]} ${LANG_NAME[lang]}`} />
        <Row label={t('profile.memberSince')} value={fmtDate(me?.member_since, lang)} />
      </div>

      <div className="mt-5 mb-2 px-1 text-[12px] font-bold uppercase tracking-[.14em] text-mute">{t('profile.language')}</div>
      <div className="relative grid grid-cols-3 gap-2 rounded-2xl border border-line bg-surface p-1.5">
        {LANGS.map((l) => (
          <button key={l} onClick={() => { if (l !== lang) { haptic.select(); void setLang(l).then(() => toast(translate(l, 'profile.langChanged'), 'success')); } }} className="relative rounded-xl py-2.5 text-[13px] font-bold">
            {l === lang && <motion.span layoutId="lang-pill" className="absolute inset-0 rounded-xl bg-neon/15 neon-ring" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
            <span className={l === lang ? 'relative text-neon' : 'relative text-silver'}>{FLAG[l]} {l.toUpperCase()}</span>
          </button>
        ))}
      </div>

      {me?.is_admin && (
        <Pressable onClick={() => { window.location.href = '/admin/'; }} className="mt-5 w-full justify-between rounded-3xl border border-neon/40 bg-neon/10 px-5 py-4 text-left neon-ring">
          <span className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-neon/20 text-neon"><Icon name="shield" /></span><span><span className="block text-[15px] font-bold">{t('profile.admin')}</span><span className="block text-[12px] text-mute">{t('profile.adminDesc')}</span></span></span>
          <Icon name="chevron" className="text-neon" />
        </Pressable>
      )}
    </div>
  );
}

const Stat = ({ label, value }: { label: string; value: number }) => <div className="rounded-2xl bg-black/30 px-4 py-3"><div className="text-[24px] font-extrabold">{value}</div><div className="text-[12px] text-mute">{label}</div></div>;
const Row = ({ label, value, mono }: { label: string; value: string; mono?: boolean }) => <div className="flex items-center justify-between gap-4 px-5 py-3.5"><span className="text-[13.5px] text-mute">{label}</span><span className={mono ? 'font-mono text-[13.5px]' : 'text-[14px] font-semibold'}>{value}</span></div>;
