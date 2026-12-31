import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'

export type NumeralSystem = 'arabic' | 'hindi'

const STORAGE_KEY = 'mishkah:numerals'
const HINDI_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩']
const ARABIC_DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

export function readStoredNumeralSystem(): NumeralSystem {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw === 'hindi' ? 'hindi' : 'arabic'
  } catch {
    return 'arabic'
  }
}

export function writeStoredNumeralSystem(system: NumeralSystem): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, system)
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Converts digits inside any string to Western Arabic (123) or Eastern Arabic/Hindi (١٢٣).
 */
export function formatDigits(input: string | number, system: NumeralSystem): string {
  const str = String(input)
  if (system === 'hindi') {
    return str.replace(/[0-9]/g, (d) => HINDI_DIGITS[Number(d)] ?? d)
  }
  return str.replace(/[٠-٩]/g, (d) => {
    const idx = HINDI_DIGITS.indexOf(d)
    return idx >= 0 ? ARABIC_DIGITS[idx] : d
  })
}

export function formatCount(num: number, system: NumeralSystem): string {
  const safe = Number.isFinite(num) ? num : 0
  const formatted = safe.toLocaleString('en-US')
  return formatDigits(formatted, system)
}

interface NumeralContextValue {
  numerals: NumeralSystem
  setNumerals: (system: NumeralSystem) => void
  toggleNumerals: () => void
  fmt: (value: string | number) => string
  fmtNum: (value: number) => string
}

const NumeralContext = createContext<NumeralContextValue>({
  numerals: 'arabic',
  setNumerals: () => {},
  toggleNumerals: () => {},
  fmt: (v) => String(v),
  fmtNum: (v) => v.toLocaleString('en-US'),
})

export const NumeralProvider: React.FC<{
  value?: NumeralSystem
  onChange?: (system: NumeralSystem) => void
  children: React.ReactNode
}> = ({ value, onChange, children }) => {
  const [internal, setInternal] = useState<NumeralSystem>(() => value ?? readStoredNumeralSystem())
  const current = value ?? internal

  useEffect(() => {
    document.documentElement.dataset.numerals = current
    writeStoredNumeralSystem(current)
  }, [current])

  const setNumerals = useCallback(
    (next: NumeralSystem) => {
      setInternal(next)
      writeStoredNumeralSystem(next)
      onChange?.(next)
    },
    [onChange]
  )

  const toggleNumerals = useCallback(() => {
    setNumerals(current === 'arabic' ? 'hindi' : 'arabic')
  }, [current, setNumerals])

  const fmt = useCallback((v: string | number) => formatDigits(v, current), [current])
  const fmtNum = useCallback((v: number) => formatCount(v, current), [current])

  return (
    <NumeralContext.Provider value={{ numerals: current, setNumerals, toggleNumerals, fmt, fmtNum }}>
      {children}
    </NumeralContext.Provider>
  )
}

export function useNumerals(): NumeralContextValue {
  return useContext(NumeralContext)
}
