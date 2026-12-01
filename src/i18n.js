// SPDX-License-Identifier: AGPL-3.0-only
import { createI18n } from 'vue-i18n'
import ptBR from './locales/pt-BR.json'
import enUS from './locales/en-US.json'
import esLA from './locales/es-LA.json'
// Labels of the DPS fields by XSD element name, kept apart for their size.
import dpsPtBR from './locales/dps/pt-BR.json'
import dpsEnUS from './locales/dps/en-US.json'
import dpsEsLA from './locales/dps/es-LA.json'

export const LOCALES = ['pt-BR', 'en-US', 'es-LA']
const KEY = 'cascalho-locale'

export function createAppI18n(locale) {
  return createI18n({
    legacy: false,
    locale,
    fallbackLocale: 'pt-BR',
    messages: {
      'pt-BR': { ...ptBR, dps_fields: dpsPtBR },
      'en-US': { ...enUS, dps_fields: dpsEnUS },
      'es-LA': { ...esLA, dps_fields: dpsEsLA }
    }
  })
}

// The language picked earlier on this browser, else pt-BR.
export function savedLocale() {
  try {
    const locale = localStorage.getItem(KEY)
    return LOCALES.includes(locale) ? locale : 'pt-BR'
  } catch {
    return 'pt-BR'
  }
}

export function saveLocale(locale) {
  try {
    localStorage.setItem(KEY, locale)
  } catch {
    // Private windows may refuse; the choice then lasts for this page.
  }
}
