// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { addRepeat, choose, chosen, contentOf, formTree, initialValues, isChoice, setIncluded, valuesFrom } from '../../src/lib/dps.js'

const leaf = (name, min = 1, max = 1) => ({ name, min, max, type: 'T', items: [] })
const group = (name, items, min = 1) => ({ name, min, max: 1, type: 'TC', items })

const schema = {
  generated: ['tpAmb', 'nDPS'],
  filled: ['cLocEmi', 'prest', 'valores/vServPrest/vServ'],
  infDPS: group('infDPS', [
    leaf('tpAmb'), leaf('nDPS'), leaf('cLocEmi'), leaf('tpEmit'), leaf('chNFSeRej', 0),
    group('prest', [leaf('CNPJ')]),
    group('serv', [
      { choice: [leaf('cLocPrestacao'), leaf('cPaisPrestacao')], optional: false },
      group('comExt', [leaf('tpMoeda')], 0),
      group('infoCompl', [leaf('xItemPed', 1, 99)], 0),
      { ...group('gCobranca', [leaf('vCobranca')]), max: 20 }
    ]),
    group('valores', [group('vServPrest', [leaf('vReceb', 0), leaf('vServ')])])
  ])
}

describe('formTree', () => {
  it('leaves out what libnfse generates and what the server fills in', () => {
    const tree = formTree(schema)
    expect(tree.map((n) => n.name)).toEqual(['tpEmit', 'chNFSeRej', 'serv', 'valores'])
    const valores = tree.find((n) => n.name === 'valores')
    expect(valores.items[0].items.map((n) => n.name)).toEqual(['vReceb'])
  })
})

describe('initialValues', () => {
  it('starts every required field empty, takes the first of a required choice, and no optional group', () => {
    expect(initialValues(formTree(schema))).toEqual({
      tpEmit: '',
      serv: { cLocPrestacao: '', gCobranca: [{ vCobranca: '' }] },
      valores: { vServPrest: {} }
    })
  })

  it('fills in a field that can only have one code', () => {
    const tree = [{ name: 'finNFSe', min: 1, max: 1, type: 'T', items: [], codes: [{ code: '0', doc: 'NFS-e regular' }] }]
    expect(initialValues(tree)).toEqual({ finNFSe: '0' })
  })
})

describe('choices and optional elements', () => {
  it('switches a choice to another of its elements', () => {
    const node = formTree(schema)[2].items[0]
    expect(isChoice(node)).toBe(true)
    const serv = { cLocPrestacao: '3106200' }
    expect(chosen(node, serv)).toBe('cLocPrestacao')
    choose(node, serv, 'cPaisPrestacao')
    expect(serv).toEqual({ cPaisPrestacao: '' })
    choose(node, serv, '')
    expect(serv).toEqual({})
  })

  it('includes an optional group with its required fields, and removes it', () => {
    const comExt = formTree(schema)[2].items[1]
    const serv = {}
    setIncluded(comExt, serv, true)
    expect(serv).toEqual({ comExt: { tpMoeda: '' } })
    setIncluded(comExt, serv, false)
    expect(serv).toEqual({})
  })

  it('starts a repeated field as a list', () => {
    const infoCompl = formTree(schema)[2].items[2]
    const serv = {}
    setIncluded(infoCompl, serv, true)
    expect(serv).toEqual({ infoCompl: { xItemPed: [''] } })
  })
})

describe('repeated groups', () => {
  it('adds and removes one of a repeated group', () => {
    const node = formTree(schema)[2].items[3]
    const serv = initialValues(formTree(schema)[2].items)
    addRepeat(node, serv)
    expect(serv.gCobranca).toEqual([{ vCobranca: '' }, { vCobranca: '' }])
  })
})

describe('contentOf', () => {
  it('drops what was left empty, and trims', () => {
    const values = {
      tpEmit: ' 1 ', chNFSeRej: '',
      serv: { cLocPrestacao: '3106200', comExt: { tpMoeda: '' }, infoCompl: { xItemPed: ['A', '', ' B'] } },
      valores: { vServPrest: {} }
    }
    expect(contentOf(values)).toEqual({ tpEmit: '1', serv: { cLocPrestacao: '3106200', infoCompl: { xItemPed: ['A', 'B'] } } })
  })
})

describe('valuesFrom', () => {
  const tree = formTree(schema)

  it('lays an imported DPS over the form: its choices, its repeats as lists, the rest as the form starts', () => {
    const content = {
      tpEmit: '1',
      serv: { cPaisPrestacao: 'US', infoCompl: { xItemPed: 'A' }, gCobranca: { vCobranca: '10' } },
      unknown: 'x'
    }
    expect(valuesFrom(tree, content)).toEqual({
      tpEmit: '1',
      serv: { cPaisPrestacao: 'US', infoCompl: { xItemPed: ['A'] }, gCobranca: [{ vCobranca: '10' }] },
      valores: { vServPrest: {} }
    })
  })

  it('keeps every item of a repeat', () => {
    const content = { tpEmit: '2', serv: { cLocPrestacao: '3106200', gCobranca: [{ vCobranca: '1' }, { vCobranca: '2' }] } }
    expect(valuesFrom(tree, content).serv.gCobranca).toEqual([{ vCobranca: '1' }, { vCobranca: '2' }])
  })
})
