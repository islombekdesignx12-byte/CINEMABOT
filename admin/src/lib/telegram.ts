export interface TgWebApp {
  initData: string
  initDataUnsafe?: { user?: { id: number; first_name?: string; username?: string; photo_url?: string } }
  ready: () => void
  expand: () => void
  close: () => void
  setHeaderColor?: (c: string) => void
  setBackgroundColor?: (c: string) => void
  setBottomBarColor?: (c: string) => void
  disableVerticalSwipes?: () => void
  openTelegramLink?: (url: string) => void
  openLink?: (url: string) => void
  HapticFeedback?: {
    impactOccurred: (s: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void
    notificationOccurred: (t: 'error' | 'success' | 'warning') => void
    selectionChanged: () => void
  }
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp }
  }
}

export const tg = (): TgWebApp | undefined => (typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined)

export const getInitData = (): string => tg()?.initData ?? ''

export function initTelegram(): void {
  const w = tg()
  if (!w) return
  try {
    w.ready()
    w.expand()
    w.setHeaderColor?.('#050505')
    w.setBackgroundColor?.('#050505')
    w.setBottomBarColor?.('#050505')
    w.disableVerticalSwipes?.()
  } catch {
    /* older clients: ignore */
  }
}

export function haptic(kind: 'light' | 'success' | 'error' | 'select' = 'light'): void {
  try {
    const h = tg()?.HapticFeedback
    if (!h) return
    if (kind === 'success' || kind === 'error') h.notificationOccurred(kind)
    else if (kind === 'select') h.selectionChanged()
    else h.impactOccurred('light')
  } catch {
    /* ignore */
  }
}

export function openExternal(url: string): void {
  const w = tg()
  try {
    if (/^https?:\/\/(t\.me|telegram\.me)\//i.test(url) && w?.openTelegramLink) return w.openTelegramLink(url)
    if (w?.openLink) return w.openLink(url)
  } catch {
    /* fall through */
  }
  window.open(url, '_blank', 'noopener')
}
