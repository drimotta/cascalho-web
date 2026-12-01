// SPDX-License-Identifier: AGPL-3.0-only
// The codes of a DPS field (libnfse's schema: [{code, doc}], doc being the
// XSD's meaning in Portuguese) as options named in the page language. The
// translations are keyed by that Portuguese meaning, so a code whose
// meaning differs between environments is still named right; pt-BR has
// shorter wording for a few of the RFB's longest meanings.

const translations = import.meta.glob('../locales/dps-codes/*.json', { eager: true, import: 'default' })

export function codeOptions(codes, locale) {
  const own = translations[`../locales/dps-codes/${locale}.json`] ?? {}
  return codes.map(({ code, doc }) => ({ value: code, text: own[doc] || doc || code }))
}
