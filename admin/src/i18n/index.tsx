import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { uz, type Dict, type Key } from './uz'
import { ru } from './ru'
import { en } from './en'
import type { Lang } from '../api/types'

export type { Key }
const DICTS: Record<Lang, Dict> = { uz, ru, en }
export const LANGS: { code: Lang; label: string; short: string }[] = [
  { code: 'uz', label: "O'zbekcha", short: 'UZ' },
  { code: 'ru', label: 'Русский', short: 'RU' },
  { code: 'en', label: 'English', short: 'EN' },
]
const STORE_KEY = 'islombek_admin_lang'

function loadLang(): Lang {
  try {
    const v = window.localStorage.getItem(STORE_KEY)
    if (v === 'uz' || v === 'ru' || v === 'en') return v
  } catch {
    /* storage unavailable */
  }
  return 'uz'
}

type Vars = Record<string, string | number>
interface Ctx {
  lang: Lang
  setLang: (l: Lang) => void
  t: (key: Key, vars?: Vars) => string
}
const I18nCtx = createContext<Ctx | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(loadLang)
  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    try {
      window.localStorage.setItem(STORE_KEY, l)
    } catch {
      /* ignore */
    }
    document.documentElement.lang = l
  }, [])
  const t = useCallback(
    (key: Key, vars?: Vars) => {
      let s: string = DICTS[lang][key] ?? uz[key] ?? key
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
      return s
    },
    [lang],
  )
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>
}

export function useI18n(): Ctx {
  const c = useContext(I18nCtx)
  if (!c) throw new Error('I18nProvider missing')
  return c
}
