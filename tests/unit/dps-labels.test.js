// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { LOCALES } from '../../src/i18n.js'
// Every element name in libnfse's staging and production layouts; refresh
// from ../libnfse/nfse/src/schema/*.txt when the XSD changes.
import names from '../fixtures/dps-element-names.json'

const labels = import.meta.glob('../../src/locales/dps/*.json', { eager: true, import: 'default' })

describe('DPS field labels', () => {
  for (const locale of LOCALES) {
    it(`cover every element of the layout in ${locale}`, () => {
      const own = labels[`../../src/locales/dps/${locale}.json`]
      expect(names.filter((n) => !own[n])).toEqual([])
    })
  }
})
