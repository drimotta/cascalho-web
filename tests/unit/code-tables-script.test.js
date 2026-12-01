// SPDX-License-Identifier: AGPL-3.0-only
// Turning the official tables, as downloaded, into the code lists the form
// searches: [code, name, detail?].
import { describe, expect, it } from 'vitest'
import { deflateRawSync } from 'node:zlib'
import {
  classTribs, indOps, municipalities, nbs, services, situations
} from '../../scripts/code-tables/tables.js'
import { readSheets } from '../../scripts/code-tables/xlsx.js'

describe('the IBGE municipalities', () => {
  it('are code, name and state, by name; a new one without a microregion takes the immediate region\'s state', () => {
    const uf = (sigla) => ({ UF: { sigla } })
    const api = [
      { id: 3106200, nome: 'Belo Horizonte', microrregiao: { mesorregiao: uf('MG') }, 'regiao-imediata': { 'regiao-intermediaria': uf('MG') } },
      { id: 5101837, nome: 'Boa Esperança do Norte', microrregiao: null, 'regiao-imediata': { 'regiao-intermediaria': uf('MT') } },
      { id: 1200401, nome: 'Acrelândia', microrregiao: { mesorregiao: uf('AC') }, 'regiao-imediata': { 'regiao-intermediaria': uf('AC') } }
    ]
    expect(municipalities(api)).toEqual([
      ['1200401', 'Acrelândia', 'AC'],
      ['3106200', 'Belo Horizonte', 'MG'],
      ['5101837', 'Boa Esperança do Norte', 'MT']
    ])
  })
})

describe('the Lista de Serviços Nacional (Anexo B)', () => {
  it('keeps the desdobros, six digits each, and drops the headings', () => {
    const rows = [
      { A: 'CÓDIGO DE TRIBUTAÇÃO NACIONAL', B: 'ITEM', C: 'SUBITEM', D: 'DESDOBRO NACIONAL', E: 'DESCRIÇÃO' },
      { A: '', B: '1', C: '0', D: '0', E: 'Serviços de Informática e congêneres.' },
      { A: '10101', B: '1', C: '1', D: '1', E: 'Análise e desenvolvimento de sistemas.' },
      { A: '170101', B: '17', C: '1', D: '1', E: ' Assessoria ou consultoria\nde qualquer natureza ' }
    ]
    expect(services(rows)).toEqual([
      ['010101', 'Análise e desenvolvimento de sistemas.'],
      ['170101', 'Assessoria ou consultoria de qualquer natureza']
    ])
  })
})

describe('the NBS 2.0 (Anexo B)', () => {
  it('keeps the nine-digit codes, without their dots', () => {
    const rows = [
      { A: 'CÓDIGO NBS', B: 'DESCRIÇÃO' },
      { A: '10101', B: 'Serviços de construção de edificações' },
      { A: '1.0101.1', B: 'Serviços de construção de edificações residenciais' },
      { A: '1.1502.10.00', B: 'Serviços de projeto, desenvolvimento e instalação de aplicativos' }
    ]
    expect(nbs(rows)).toEqual([['115021000', 'Serviços de projeto, desenvolvimento e instalação de aplicativos']])
  })
})

describe('the indicador de operação (Anexo C)', () => {
  it('names each code by the supply it describes, carried down merged cells, and where it takes place', () => {
    const rows = [
      { A: 'Art. 11', B: 'Tipo de operação', D: 'Característica do fornecimento', G: 'Código indOp', H: 'Local do fornecimento a ser identificado no Dfe' },
      { A: 'Inc. III', D: 'Execução de serviços diversos', G: '030101', H: 'Estabelecimento do fornecedor' },
      { A: '', D: '', G: '030102', H: 'Endereço do adquirente' }
    ]
    expect(indOps(rows)).toEqual([
      ['030101', 'Execução de serviços diversos: Estabelecimento do fornecedor'],
      ['030102', 'Execução de serviços diversos: Endereço do adquirente']
    ])
  })
})

describe('the CST and cClassTrib of the IBS and CBS (RFB open data)', () => {
  const api = [
    { codigo: '000', descricao: 'Tributação integral', classificacoesTributarias: [
      { codigo: '000002', descricao: 'Exploração de via' }, { codigo: '000001', descricao: 'Situações tributadas integralmente' }
    ] },
    { codigo: '200', descricao: 'Alíquota reduzida', classificacoesTributarias: [{ codigo: '200001', descricao: 'Aquisições de máquinas' }] }
  ]

  it('lists the situations', () => {
    expect(situations(api)).toEqual([['000', 'Tributação integral'], ['200', 'Alíquota reduzida']])
  })

  it('lists every classification, by code', () => {
    expect(classTribs(api)).toEqual([
      ['000001', 'Situações tributadas integralmente'], ['000002', 'Exploração de via'], ['200001', 'Aquisições de máquinas']
    ])
  })
})

describe('reading a spreadsheet', () => {
  it('gives each sheet\'s rows by column, shared and inline strings alike', () => {
    const xlsx = zip({
      'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="LISTA" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/sharedStrings.xml': '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Análise &amp; desenvolvimento</t></si><si><r><t>Progra</t></r><r><t>mação</t></r></si></sst>',
      'xl/worksheets/sheet1.xml': '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
        '<row r="1"><c r="A1"><v>10101</v></c><c r="B1" t="s"><v>0</v></c></row>' +
        '<row r="2"><c r="A2" t="inlineStr"><is><t>x</t></is></c><c r="C2" t="s"><v>1</v></c></row>' +
        '</sheetData></worksheet>'
    })
    expect(readSheets(xlsx)).toEqual({
      LISTA: [{ A: '10101', B: 'Análise & desenvolvimento' }, { A: 'x', C: 'Programação' }]
    })
  })
})

// A zip of deflated files, as spreadsheets are.
function zip(files) {
  const locals = []
  const centrals = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = Buffer.from(name)
    const data = deflateRawSync(Buffer.from(text))
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(Buffer.byteLength(text), 22)
    local.writeUInt16LE(nameBytes.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(8, 10)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(Buffer.byteLength(text), 24)
    central.writeUInt16LE(nameBytes.length, 28)
    central.writeUInt32LE(offset, 42)
    locals.push(local, nameBytes, data)
    centrals.push(central, nameBytes)
    offset += local.length + nameBytes.length + data.length
  }
  const directory = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 8)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, directory, end])
}
