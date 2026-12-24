import { ApiError } from '../api/client'
import type { Key } from '../i18n'

const KNOWN = new Set([
  'rate_limited', 'forbidden', 'blocked', 'protected', 'not_found', 'validation_error', 'network', 'upstream_error', 'busy', 'bad_state',
  'photo_too_large', 'photo_type', 'invalid_text', 'invalid_button', 'telegram_error', 'server_error',
])

/** Localised message for any thrown value. */
export function errorText(e: unknown, t: (k: Key, v?: Record<string, string | number>) => string): string {
  if (e instanceof ApiError) {
    if (e.code === 'rate_limited' && e.retryAfter) return t('err.rate_limited_in', { n: e.retryAfter })
    if (KNOWN.has(e.code)) return t(`err.${e.code}` as Key)
    return e.message || t('err.generic')
  }
  return t('err.generic')
}
