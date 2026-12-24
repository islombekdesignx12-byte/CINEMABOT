import { createContext, useContext } from 'react'
import type { Me } from '../api'
export const AuthCtx = createContext<Me | null>(null)
export const useMe = (): Me => {
  const m = useContext(AuthCtx)
  if (!m) throw new Error('auth')
  return m
}
export const isSuper = (m: Me) => m.role === 'super'
