import { createI18n } from 'vue-i18n'

import de from './de'
import en from './en'

export type Locale = 'de' | 'en'

export const LOCALE_STORAGE_KEY = 'matchmaker:locale'

export function isLocale(value: unknown): value is Locale {
  return value === 'de' || value === 'en'
}

function detectLocale(): Locale {
  if (typeof window !== 'undefined') {
    const fromUrl = new URLSearchParams(window.location.search).get('lang')
    if (isLocale(fromUrl)) return fromUrl

    try {
      const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY)
      if (isLocale(stored)) return stored
    } catch {
      // localStorage can be unavailable in strict privacy modes.
    }
  }

  if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('de')) {
    return 'de'
  }
  return 'en'
}

export const i18n = createI18n({
  legacy: false,
  locale: detectLocale(),
  fallbackLocale: 'de',
  messages: { de, en },
})
