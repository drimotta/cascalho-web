// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { LOCALES } from '../../src/i18n.js'
// Every element name in libnfse's staging and production layouts; refresh
// from ../libnfse/nfse/src/schema/*.txt when the XSD changes.
import names from '../fixtures/dps-element-names.json'
// Every meaning of a code in those layouts (src/schema/*-codes.txt, for the
// types the layouts use), in Portuguese as the XSD has it.
import meanings from '../fixtures/dps-code-meanings.json'

const labels = import.meta.glob('../../src/locales/dps/*.json', { eager: true, import: 'default' })
const codes = import.meta.glob('../../src/locales/dps-codes/*.json', { eager: true, import: 'default' })

describe('DPS field labels', () => {
  for (const locale of LOCALES) {
    it(`cover every element of the layout in ${locale}`, () => {
      const own = labels[`../../src/locales/dps/${locale}.json`]
      expect(names.filter((n) => !own[n])).toEqual([])
    })
  }

  for (const locale of LOCALES.filter((l) => l !== 'pt-BR')) {
    it(`translate every code meaning into ${locale}`, () => {
      const own = codes[`../../src/locales/dps-codes/${locale}.json`] ?? {}
      expect(meanings.filter((m) => !own[m])).toEqual([])
    })
  }
})
