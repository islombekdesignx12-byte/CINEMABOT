export interface TgUser {
  id?: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

interface TgButton {
  show(): void;
  hide(): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
}

export interface TgWebApp {
  initData: string;
  initDataUnsafe?: { user?: TgUser };
  platform?: string;
  ready(): void;
  expand(): void;
  close(): void;
  setHeaderColor?(c: string): void;
  setBackgroundColor?(c: string): void;
  setBottomBarColor?(c: string): void;
  disableVerticalSwipes?(): void;
  openTelegramLink?(url: string): void;
  openLink?(url: string, opts?: Record<string, unknown>): void;
  BackButton?: TgButton;
  HapticFeedback?: {
    impactOccurred(s: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
    notificationOccurred(s: 'error' | 'success' | 'warning'): void;
    selectionChanged(): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp };
  }
}

export const tg = (): TgWebApp | undefined => {
  try {
    return window.Telegram?.WebApp;
  } catch {
    return undefined;
  }
};

export const getInitData = (): string => tg()?.initData ?? '';
export const tgUser = (): TgUser | undefined => tg()?.initDataUnsafe?.user;

export function initTelegram(): void {
  const w = tg();
  if (!w) return;
  try {
    w.ready();
    w.expand();
  } catch {
    /* ignore */
  }
  const safe = (fn?: (c: string) => void) => {
    try {
      fn?.call(w, '#050505');
    } catch {
      /* older clients */
    }
  };
  safe(w.setHeaderColor);
  safe(w.setBackgroundColor);
  safe(w.setBottomBarColor);
  try {
    w.disableVerticalSwipes?.();
  } catch {
    /* ignore */
  }
}

const h = () => tg()?.HapticFeedback;
export const haptic = {
  tap: () => { try { h()?.impactOccurred('light'); } catch { /* */ } },
  press: () => { try { h()?.impactOccurred('medium'); } catch { /* */ } },
  select: () => { try { h()?.selectionChanged(); } catch { /* */ } },
  success: () => { try { h()?.notificationOccurred('success'); } catch { /* */ } },
  error: () => { try { h()?.notificationOccurred('error'); } catch { /* */ } },
  warning: () => { try { h()?.notificationOccurred('warning'); } catch { /* */ } },
};

export function openTgLink(url: string): void {
  const w = tg();
  try {
    if (/^https?:\/\/(t|telegram)\.me\//i.test(url) && w?.openTelegramLink) w.openTelegramLink(url);
    else if (w?.openLink) w.openLink(url);
    else window.open(url, '_blank', 'noopener');
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}
