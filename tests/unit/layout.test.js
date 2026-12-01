// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { initialValues } from '../../src/lib/dps.js'
import { layout } from '../../src/lib/layout.js'

const leaf = (name, min = 1) => ({ name, min, max: 1, type: 'T', items: [] })
const group = (name, items, min = 1) => ({ name, min, max: 1, type: 'T', items })

const tree = [
  leaf('tpEmit'),
  group('dest', [leaf('xNome')], 0),
  group('interm', [leaf('xNome')], 0),
  group('serv', [
    group('locPrest', [{ choice: [leaf('cLocPrestacao'), leaf('cPaisPrestacao')], optional: false }]),
    group('cServ', [leaf('xDescServ')]),
    group('comExt', [leaf('tpMoeda')], 0),
    leaf('xNovoServ', 0)
  ]),
  group('valores', [group('trib', [leaf('pAliq')])]),
  leaf('xNovoCampo', 0)
]

const names = (section) => section.entries.map((e) => e.node.name)

describe('the NFS-e form layout', () => {
  const values = initialValues(tree)
  const steps = layout(tree, values)
  const section = (id) => steps.flatMap((s) => s.sections).find((s) => s.id === id)

  it('has the steps of the government\'s form: people, service, amounts', () => {
    expect(steps.map((s) => s.id)).toEqual(['people', 'service', 'values'])
    expect(steps[0].sections.map((s) => s.id)).toEqual(['general', 'provider', 'taker', 'recipient', 'intermediary'])
  })

  it('puts each part of the DPS in its section, bound to its own group', () => {
    expect(names(section('general'))).toEqual(['tpEmit'])
    expect(names(section('recipient'))).toEqual(['dest'])
    expect(names(section('service'))).toEqual(['locPrest', 'cServ', 'xNovoServ'])
    expect(section('service').entries[0].values).toBe(values.serv)
    expect(section('service').entries[0].prefix).toBe('serv/')
    expect(names(section('foreign_trade'))).toEqual(['comExt'])
    expect(names(section('taxes'))).toEqual(['trib'])
  })

  it('keeps whatever it does not know, so nothing is lost', () => {
    expect(names(section('other'))).toEqual(['xNovoCampo'])
    expect(names(section('service')).at(-1)).toBe('xNovoServ')
    expect(section('service').entries.at(-1).prefix).toBe('serv/')
  })

  it('leaves out sections with nothing to fill in', () => {
    expect(section('work_event')).toBeUndefined()
  })
})
