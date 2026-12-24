import { useCallback, useRef } from 'react';
import * as API from '../api';
import type { Movie } from '../api';
import { haptic } from '../lib/tg';
import { useApp } from './useApp';

/** "Watch via Telegram": the bot sends the movie card to the user's chat. */
export function useTelegramSend() {
  const { toast, t } = useApp();
  const busy = useRef(false);
  return useCallback(async (m: Movie) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await API.sendToTelegram(m.code);
      haptic.success();
      toast(t('movie.sentTg'), 'success', t('movie.sentTgSub'));
    } catch (e) {
      haptic.error();
      const code = e instanceof API.ApiError ? e.code : '';
      toast(code === 'bot_blocked' ? t('err.botBlocked') : code === 'rate_limited' ? t('err.rate') : code === 'network' ? t('err.network') : t('err.tgSend'), 'error');
    } finally {
      busy.current = false;
    }
  }, [toast, t]);
}
