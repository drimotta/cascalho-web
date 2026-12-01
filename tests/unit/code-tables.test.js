// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { entryText, loadTable, search, tableFor } from '../../src/lib/code-tables.js'

const leaf = (name, type) => ({ name, min: 1, max: 1, type, items: [] })

describe('which official table a DPS field takes its code from', () => {
  it('goes by the XSD type', () => {
    expect(tableFor(leaf('cLocPrestacao', 'TSCodMunIBGE'))).toBe('municipalities')
    expect(tableFor(leaf('cMun', 'TSCodMunIBGE'))).toBe('municipalities')
    expect(tableFor(leaf('cTribNac', 'TSCodTribNac'))).toBe('services')
    expect(tableFor(leaf('cNBS', 'TSCodNBS'))).toBe('nbs')
    expect(tableFor(leaf('cPaisResult', 'TSCodPaisISO'))).toBe('countries')
    expect(tableFor(leaf('CST', 'TSRTCCodSitTrib'))).toBe('cst')
    expect(tableFor(leaf('cClassTribReg', 'TSRTCCodClassTrib'))).toBe('cclasstrib')
    expect(tableFor(leaf('cIndOp', 'TSRTCCodIndOp'))).toBe('indop')
  })

  it('or by name, for a municipality the XSD types as any seven digits', () => {
    expect(tableFor(leaf('cMunDocFiscal', 'TSNum7Dig'))).toBe('municipalities')
    expect(tableFor(leaf('nNFS', 'TSNum7Dig'))).toBe(null)
  })

  it('none for a field the municipality defines, a group, or one with its codes in the XSD', () => {
    expect(tableFor(leaf('cTribMun', 'TSCodTribMun'))).toBe(null)
    expect(tableFor({ name: 'endNac', min: 1, max: 1, type: 'TSCodMunIBGE', items: [leaf('cMun', 'TSCodMunIBGE')] })).toBe(null)
    expect(tableFor({ ...leaf('cPais', 'TSCodPaisISO'), codes: [{ code: 'BR', doc: 'Brasil' }] })).toBe(null)
  })
})

describe('the tables', () => {
  it('name each municipality with its state', async () => {
    const all = await loadTable('municipalities', 'pt-BR')
    expect(all.length).toBeGreaterThan(5500)
    const bh = all.find((e) => e.code === '3106200')
    expect(entryText(bh)).toBe('Belo Horizonte (MG) — 3106200')
  })

  it('show the service and NBS codes the way the annexes write them', async () => {
    const services = await loadTable('services', 'pt-BR')
    expect(entryText(services.find((e) => e.code === '010101'))).toBe('Análise e desenvolvimento de sistemas. — 01.01.01')
    const nbs = await loadTable('nbs', 'pt-BR')
    expect(entryText(nbs.find((e) => e.code === '115011000'))).toBe('Serviços de consultoria em tecnologia da informação (TI) — 1.1501.10.00')
  })

  it('name the countries in the page language', async () => {
    expect(entryText((await loadTable('countries', 'en-US')).find((e) => e.code === 'US'))).toBe('United States — US')
    expect(entryText((await loadTable('countries', 'pt-BR')).find((e) => e.code === 'US'))).toBe('Estados Unidos — US')
  })

  it('cover the IBS and CBS codes', async () => {
    expect((await loadTable('cst', 'pt-BR')).find((e) => e.code === '000').name).toBe('Tributação integral')
    expect((await loadTable('cclasstrib', 'pt-BR')).some((e) => e.code === '000001')).toBe(true)
    expect((await loadTable('indop', 'pt-BR')).some((e) => e.code === '100301')).toBe(true)
  })
})

describe('an entry without a name', () => {
  it('is its code', () => {
    expect(entryText({ code: '007', name: '' })).toBe('007')
    expect(entryText({ code: '007', name: '', detail: 'Belo Horizonte' })).toBe('007 (Belo Horizonte)')
  })
})

describe('searching a table', () => {
  const towns = [
    { code: '3106200', name: 'Belo Horizonte', detail: 'MG' },
    { code: '3106705', name: 'Betim', detail: 'MG' },
    { code: '1501402', name: 'Belém', detail: 'PA' },
    { code: '2611606', name: 'Recife', detail: 'PE' },
    { code: '3550308', name: 'São Paulo', detail: 'SP' },
    { code: '4314902', name: 'Porto Alegre', detail: 'RS' }
  ]
  const codes = (found) => found.map((e) => e.code)

  it('suggests nothing for fewer than three letters', () => {
    expect(search(towns, '')).toEqual([])
    expect(search(towns, 'Be')).toEqual([])
  })

  it('finds names from three letters, ignoring case and accents', () => {
    expect(codes(search(towns, 'bel'))).toEqual(['3106200', '1501402'])
    expect(codes(search(towns, 'BELEM'))).toEqual(['1501402'])
    expect(codes(search(towns, 'sao pau'))).toEqual(['3550308'])
  })

  it('matches every word, the state included', () => {
    expect(codes(search(towns, 'paulo sp'))).toEqual(['3550308'])
    expect(codes(search(towns, 'paulo rj'))).toEqual([])
  })

  it('puts names that start with the text before those that only contain it', () => {
    expect(codes(search(towns, 'ale'))).toEqual(['4314902'])
    const list = [{ code: '1', name: 'Nova Alegria' }, { code: '2', name: 'Alegrete' }]
    expect(codes(search(list, 'ale'))).toEqual(['2', '1'])
  })

  it('looks codes up from the first digit, dots and spaces aside', () => {
    expect(codes(search(towns, '3'))).toEqual(['3106200', '3106705', '3550308'])
    expect(codes(search(towns, '31062'))).toEqual(['3106200'])
    const nbs = [{ code: '115011000', name: 'Consultoria em TI' }, { code: '115021000', name: 'Projeto de aplicativos' }]
    expect(codes(search(nbs, '1.1502'))).toEqual(['115021000'])
  })

  it('looks a letter code up from its first letter', () => {
    const countries = [{ code: 'US', name: 'United States' }, { code: 'UY', name: 'Uruguay' }, { code: 'AU', name: 'Australia' }]
    expect(codes(search(countries, 'us'))).toEqual(['US'])
    expect(codes(search(countries, 'u'))).toEqual(['US', 'UY'])
    expect(codes(search(countries, 'urug'))).toEqual(['UY'])
  })

  it('stops at a limit', () => {
    expect(search(towns, '', 50)).toEqual([])
    expect(search(towns, '3', 2)).toHaveLength(2)
  })
})
