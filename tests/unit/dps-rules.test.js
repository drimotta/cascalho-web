// SPDX-License-Identifier: AGPL-3.0-only
// The DPS validation rules of Anexo I (anexo-i-sefin-adn-dps-nfse-snnfse
// v1.01, 2026-02-09) that make an element required, forbidden or
// conditional, one case per rule code.
import { describe, expect, it } from 'vitest'
import { RULES, ruleState } from '../../src/lib/dps-rules.js'

// The form's values with `over` laid in at each path.
function root(over = {}) {
  const r = { tpEmit: '1', serv: { locPrest: { cLocPrestacao: '3106200' }, cServ: { cTribNac: '010101' } }, valores: { trib: { tribMun: { tribISSQN: '1', tpRetISSQN: '1' } } } }
  for (const [path, value] of Object.entries(over)) {
    const keys = path.split('/')
    let at = r
    for (const k of keys.slice(0, -1)) at = at[k] ??= {}
    if (value === undefined) delete at[keys.at(-1)]
    else at[keys.at(-1)] = value
  }
  return r
}
const group = (r, path) => path.split('/').slice(0, -1).reduce((v, k) => v?.[k] ?? {}, r)
const identity = (over = {}) => ({ simples_nacional: '1', special_regime: '0', ...over })
const brazilian = { country: 'BR' }
const foreign = { country: 'US' }

// [code, path, form values, identity, payer, expected {shown, required}]
const CASES = [
  ['E0029', 'cMotivoEmisTI', root(), identity(), brazilian, { shown: false }],
  ['E0029', 'cMotivoEmisTI', root({ tpEmit: '2' }), identity(), brazilian, { shown: true, required: false }],
  ['E0034', 'chNFSeRej', root({ tpEmit: '2', cMotivoEmisTI: '1' }), identity(), brazilian, { shown: false }],
  ['E0034', 'chNFSeRej', root({ tpEmit: '3', cMotivoEmisTI: '4' }), identity(), brazilian, { shown: true, required: true }],
  ['E0078', 'subst/xMotivo', root({ 'subst/cMotivo': '99' }), identity(), brazilian, { shown: true, required: true }],
  ['E0078', 'subst/xMotivo', root({ 'subst/cMotivo': '01' }), identity(), brazilian, { shown: true, required: false }],
  ['E0292', 'interm/xNome', root({ 'interm/NIF': 'X1' }), identity(), brazilian, { shown: true, required: true }],
  ['E0292', 'interm/xNome', root({ 'interm/CNPJ': '11222333000181' }), identity(), brazilian, { shown: true, required: false }],
  ['E0318', 'serv/cServ/cNBS', root(), identity(), foreign, { shown: true, required: true }],
  ['E0318', 'serv/cServ/cNBS', root({ 'serv/locPrest': { cPaisPrestacao: 'US' } }), identity(), brazilian, { shown: true, required: true }],
  ['E0322', 'serv/cServ/cNBS', root({ IBSCBS: { cIndOp: '100301' } }), identity(), brazilian, { shown: true, required: true }],
  ['E0318', 'serv/cServ/cNBS', root(), identity(), brazilian, { shown: true, required: false }],
  ['E0330', 'serv/comExt', root(), identity(), foreign, { shown: true, required: true }],
  ['E0330', 'serv/comExt', root({ 'valores/trib/tribMun/tribISSQN': '3' }), identity(), brazilian, { shown: true, required: true }],
  ['E0330', 'serv/comExt', root(), identity(), brazilian, { shown: true, required: false }],
  ['E0354', 'serv/comExt/nDI', root({ 'serv/comExt/movTempBens': '1' }), identity(), foreign, { shown: false }],
  ['E0352', 'serv/comExt/nDI', root({ 'serv/comExt/movTempBens': '2' }), identity(), foreign, { shown: true, required: true }],
  ['E0354', 'serv/comExt/nRE', root({ 'serv/comExt/movTempBens': '1' }), identity(), foreign, { shown: false }],
  ['E0356', 'serv/comExt/nRE', root({ 'serv/comExt/movTempBens': '3' }), identity(), foreign, { shown: true, required: true }],
  ['E0372', 'serv/obra', root(), identity(), brazilian, { shown: false }],
  ['E0370', 'serv/obra', root({ 'serv/cServ/cTribNac': '070201' }), identity(), brazilian, { shown: true, required: true }],
  ['E0372', 'serv/obra', root({ 'serv/cServ/cTribNac': '990101' }), identity(), brazilian, { shown: true, required: false }],
  ['E0392', 'serv/atvEvento', root(), identity(), brazilian, { shown: false }],
  ['E0390', 'serv/atvEvento', root({ 'serv/cServ/cTribNac': '120101' }), identity(), brazilian, { shown: true, required: true }],
  ['E0424', 'valores/vServPrest/vReceb', root(), identity(), brazilian, { shown: false }],
  ['E0423', 'valores/vServPrest/vReceb', root({ tpEmit: '3' }), identity(), brazilian, { shown: true, required: true }],
  ['E0435', 'valores/vDedRed', root({ 'valores/trib/tribMun/tribISSQN': '3' }), identity(), brazilian, { shown: false }],
  ['E0436', 'valores/vDedRed', root(), identity({ simples_nacional: '2' }), brazilian, { shown: false }],
  ['E0438', 'valores/vDedRed', root(), identity({ special_regime: '1' }), brazilian, { shown: false }],
  ['E0435', 'valores/vDedRed', root(), identity(), brazilian, { shown: true, required: false }],
  ['E0468', 'valores/vDedRed/documentos/docDedRed/xDescOutDed', { tpDedRed: '99' }, identity(), brazilian, { shown: true, required: true }],
  ['E0470', 'valores/vDedRed/documentos/docDedRed/xDescOutDed', { tpDedRed: '1' }, identity(), brazilian, { shown: false }],
  ['E0591', 'valores/trib/tribMun/cPaisResult', root(), identity(), foreign, { shown: false }],
  ['E0590', 'valores/trib/tribMun/cPaisResult', root({ 'valores/trib/tribMun/tribISSQN': '3' }), identity(), foreign, { shown: true }],
  ['E0592', 'valores/trib/tribMun/tpImunidade', root(), identity(), brazilian, { shown: false }],
  ['E0592', 'valores/trib/tribMun/tpImunidade', root({ 'valores/trib/tribMun/tribISSQN': '2' }), identity(), brazilian, { shown: true, required: true }],
  ['E0585', 'valores/trib/tribMun/exigSusp', root({ 'valores/trib/tribMun/tribISSQN': '4' }), identity(), brazilian, { shown: false }],
  ['E0585', 'valores/trib/tribMun/exigSusp', root(), identity(), brazilian, { shown: true, required: false }],
  ['E0533', 'valores/trib/tribMun/BM', root({ 'valores/trib/tribMun/tribISSQN': '2' }), identity(), brazilian, { shown: false }],
  ['E0534', 'valores/trib/tribMun/BM', root(), identity({ simples_nacional: '2' }), brazilian, { shown: false }],
  ['E0535', 'valores/trib/tribMun/BM', root(), identity({ special_regime: '6' }), brazilian, { shown: false }],
  ['E0533', 'valores/trib/tribMun/BM', root(), identity(), brazilian, { shown: true, required: false }],
  ['E0580', 'valores/trib/tribMun/tpRetISSQN', root({ 'valores/trib/tribMun/tribISSQN': '3' }), identity(), foreign, { shown: false, otherwise: '1' }],
  ['E0583', 'valores/trib/tribMun/tpRetISSQN', root(), identity({ simples_nacional: '2' }), brazilian, { shown: false, otherwise: '1' }],
  ['E0588', 'valores/trib/tribMun/tpRetISSQN', root(), identity({ special_regime: '3' }), brazilian, { shown: false, otherwise: '1' }],
  ['E0580', 'valores/trib/tribMun/tpRetISSQN', root(), identity(), brazilian, { shown: true, required: true }],
  ['E0602', 'valores/trib/tribMun/pAliq', root({ 'valores/trib/tribMun/tribISSQN': '2' }), identity({ simples_nacional: '3' }), brazilian, { shown: false }],
  ['E0600', 'valores/trib/tribMun/pAliq', root(), identity({ simples_nacional: '2' }), brazilian, { shown: false }],
  ['E0604', 'valores/trib/tribMun/pAliq', root(), identity({ simples_nacional: '3', special_regime: '2' }), brazilian, { shown: false }],
  ['E0617', 'valores/trib/tribMun/pAliq', root(), identity(), brazilian, { shown: false }],
  ['E0625', 'valores/trib/tribMun/pAliq', root(), identity({ simples_nacional: '3', simples_settlement: '1' }), brazilian, { shown: false }],
  ['E0621', 'valores/trib/tribMun/pAliq', root({ 'valores/trib/tribMun/tpRetISSQN': '2' }), identity({ simples_nacional: '3', simples_settlement: '1' }), brazilian, { shown: true, required: true }],
  ['E0635', 'valores/trib/tribMun/pAliq', root(), identity({ simples_nacional: '3', simples_settlement: '2' }), brazilian, { shown: false }],
  ['E0676', 'valores/trib/tribFed', root(), identity({ simples_nacional: '2' }), brazilian, { shown: false }],
  ['E0676', 'valores/trib/tribFed', root(), identity(), brazilian, { shown: true, required: false }],
  ['E0720', 'valores/trib/tribFed/vRetCSLL', { piscofins: { tpRetPisCofins: '0' } }, identity(), brazilian, { shown: false }],
  ['E0724', 'valores/trib/tribFed/vRetCSLL', { piscofins: { tpRetPisCofins: '1' } }, identity(), brazilian, { shown: true, required: true }],
  ['E0724', 'valores/trib/tribFed/vRetCSLL', { piscofins: { tpRetPisCofins: '2' } }, identity(), brazilian, { shown: true, required: false }],
  ['E0904', 'IBSCBS/tpOper', root({ IBSCBS: {} }), identity(), brazilian, { shown: false }],
  ['E0903', 'IBSCBS/tpOper', root({ IBSCBS: { tpEnteGov: '1' } }), identity(), brazilian, { shown: true, required: true }],
  ['E0903', 'IBSCBS/tpOper', root({ IBSCBS: {}, 'serv/cServ/cTribNac': '170201' }), identity(), brazilian, { shown: false }],
  ['E0903', 'IBSCBS/tpOper', root({ IBSCBS: {}, 'serv/cServ/cTribNac': '171201' }), identity(), brazilian, { shown: true, required: true }],
  ['E0906', 'IBSCBS/gRefNFSe', root({ IBSCBS: { tpOper: '1' } }), identity(), brazilian, { shown: false }],
  ['E0905', 'IBSCBS/gRefNFSe', root({ IBSCBS: { tpOper: '2' } }), identity(), brazilian, { shown: true, required: true }],
  ['E0910', 'IBSCBS/dest', root({ IBSCBS: { indDest: '0' } }), identity(), brazilian, { shown: false }],
  ['E0910', 'IBSCBS/dest', root({ IBSCBS: { indDest: '1' } }), identity(), brazilian, { shown: true, required: true }],
  ['E0910', 'dest', root({ indDest: '1' }), identity(), brazilian, { shown: true, required: true }],
  ['E0928', 'IBSCBS/imovel', root({ IBSCBS: { cIndOp: '100301' } }), identity(), brazilian, { shown: false }],
  ['E0932', 'IBSCBS/imovel', root({ IBSCBS: { cIndOp: '020101' } }), identity(), brazilian, { shown: true, required: true }],
  ['E0931', 'IBSCBS/imovel', root({ IBSCBS: { cIndOp: '020101' }, 'serv/cServ/cTribNac': '070201' }), identity(), brazilian, { shown: false }],
  ['E0952', 'IBSCBS/valores/gReeRepRes/documentos/xTpReeRepRes', { tpReeRepRes: '99' }, identity(), brazilian, { shown: true, required: true }],
  ['E0952', 'IBSCBS/valores/gReeRepRes/documentos/xTpReeRepRes', { tpReeRepRes: '01' }, identity(), brazilian, { shown: false }]
]

// The municipality of incidence without an active convênio, as ADN said.
const INACTIVE = [
  ['E0619', identity(), {}, { shown: true, required: true }],
  ['E0628', identity({ simples_nacional: '3', simples_settlement: '1' }), { 'valores/trib/tribMun/tpRetISSQN': '2' }, { shown: true, required: true }],
  ['E0631', identity({ simples_nacional: '3', simples_settlement: '1' }), {}, { shown: false }],
  ['E0640', identity({ simples_nacional: '3', simples_settlement: '3' }), {}, { shown: true, required: true }]
]

describe('the rate (pAliq) where the convênio is not active', () => {
  it.each(INACTIVE)('%s', (code, id, over, expected) => {
    const r = root(over)
    const state = ruleState('valores/trib/tribMun/pAliq', r.valores.trib.tribMun, { root: r, identity: id, payer: brazilian, agreementActive: false })
    expect(state).toMatchObject(expected)
    expect(state.rule.codes).toContain(code)
  })
})

describe('the Anexo I rules', () => {
  it.each(CASES)('%s: %s', (code, path, values, id, payer, expected) => {
    const isRoot = values.tpEmit !== undefined || values.serv !== undefined
    const ctx = { root: isRoot ? values : root(), identity: id, payer }
    const state = ruleState(path, isRoot ? group(values, path) : values, ctx)
    expect(state).toMatchObject(expected)
    expect(RULES.find((r) => state.rule === r).codes).toContain(code)
  })

  it('leave an element no rule names as it is', () => {
    expect(ruleState('serv/cServ/xDescServ', {}, { root: root() })).toEqual({ shown: true, required: false, rule: null })
  })

  it('match the element at the end of a path, wherever the group sits', () => {
    expect(ruleState('infDPS/cMotivoEmisTI', {}, { root: root({ tpEmit: '2' }) }).shown).toBe(true)
  })

  it('cite at least one rule code each', () => {
    for (const r of RULES) expect(r.codes).toMatch(/^E\d{4}( E\d{4})*$/)
  })
})
