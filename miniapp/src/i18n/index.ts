import type { Labels, Lang } from '../api/types';
import { DICT, type Key } from './dict';

export type { Key };

export function translate(lang: Lang, key: Key, vars?: Record<string, string | number>): string {
  let s = DICT[lang]?.[key] ?? DICT.uz[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

export function normLang(v: string | null | undefined): Lang | null {
  const x = (v ?? '').toLowerCase().slice(0, 2);
  return x === 'uz' || x === 'ru' || x === 'en' ? x : null;
}

export function pickLabel(labels: Labels | undefined, key: string, lang: Lang): string {
  const l = labels?.[lang] ?? labels?.uz ?? labels?.en ?? labels?.ru;
  if (l) return l;
  const k = key.replace(/[_-]+/g, ' ');
  return k.charAt(0).toUpperCase() + k.slice(1);
}
