import { useCallback, useState } from 'react';
import { ApiError, sendToTelegram } from '../api';
import { haptic } from '../lib/tg';
import { useApp } from './useApp';

export function useSendTelegram(code: number) {
  const { t, toast } = useApp();
  const [sending, setSending] = useState(false);
  const send = useCallback(async () => {
    if (sending) return;
    setSending(true);
    try {
      await sendToTelegram(code);
      haptic.success();
      toast(t('movie.sentTg'), 'success', t('movie.sentTgSub'));
    } catch (e) {
      haptic.error();
      const c = e instanceof ApiError ? e : null;
      if (c?.code === 'subscription_required') return;
      toast(c?.code === 'bot_blocked' ? t('err.botBlocked') : c?.code === 'network' ? t('err.network') : c?.code === 'rate_limited' ? t('err.rate') : t('err.tgSend'), 'error');
    } finally {
      setSending(false);
    }
  }, [code, sending, t, toast]);
  return { send, sending };
}
