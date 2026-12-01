// SPDX-License-Identifier: AGPL-3.0-only
// When the DPS asks for an element, from the validation rules of Anexo I
// (anexo-i-sefin-adn-dps-nfse-snnfse v1.01, 2026-02-09): each rule cites
// the codes the RFB rejects with. An element no rule names is asked as the
// XSD says.
//
// A rule matches the end of an element's path. Its functions take the
// context ({root: the form's values, identity, payer}) and the values of
// the element's group:
//   when      the element applies; otherwise it is hidden and its value
//             goes (or becomes `otherwise`)
//   required  it must be there, so it is asked without an opt-in
//
// Left out on purpose, as the form cannot know them: rules on what
// libnfse and the server fill in (prest, toma, cLocEmi), on municipal
// parameters and registries (CNC, convênio, benefits, regimes; levels 2
// and 3 that query them), the export scenarios of EXPORTACAO_EMISSÃO_NFS-e
// (E0529, E0530, and cPaisResult's E0590 beyond "only for exports"), and
// the RFB calculator's flags for gTribRegular and gDif (E0964, E0972).
// pAliq takes the convênio of the municipality of incidence from ADN
// (context.agreementActive) when the codes were looked up there, and
// otherwise assumes it active, as for any municipality issuing through
// the national system.

const at = (values, path) => path.split('/').reduce((v, k) => (v == null ? undefined : v[k]), values)
const has = (values, path) => at(values, path) !== undefined

const tpEmit = (c) => at(c.root, 'tpEmit') ?? '1'
const tribISSQN = (c) => at(c.root, 'valores/trib/tribMun/tribISSQN')
const tpRetISSQN = (c) => at(c.root, 'valores/trib/tribMun/tpRetISSQN')
const cTribNac = (c) => at(c.root, 'serv/cServ/cTribNac') ?? ''
const cIndOp = (c) => at(c.root, 'IBSCBS/cIndOp') ?? ''
const simples = (c) => c.identity?.simples_nacional
const mei = (c) => simples(c) === '2'
const specialRegime = (c) => (c.identity?.special_regime ?? '0') !== '0'
const taxable = (c) => (tribISSQN(c) ?? '1') === '1'
const settlement = (c) => c.identity?.simples_settlement
const retained = (c) => ['2', '3'].includes(tpRetISSQN(c))

// pAliq, past E0600 (MEI), E0602 (not taxable) and E0604 (special regime):
// a provider outside the Simples gives it only where the convênio is not
// active (E0617, E0619); a ME/EPP settling through the Simples only when
// the ISSQN is retained (E0621, E0625, E0628, E0631); a ME/EPP settling
// the ISSQN outside it only where the convênio is not active (E0635,
// E0640).
function rateAsked(c) {
  if (!taxable(c) || mei(c) || specialRegime(c)) return false
  const active = c.agreementActive !== false
  if (simples(c) === '1') return !active
  if (simples(c) === '3') return settlement(c) === '1' ? retained(c) : !active
  return false
}

// Where foreign trade shows: the taker abroad, the intermediary abroad, a
// country as the place of service.
const abroad = (c) =>
  (c.payer?.country !== undefined && c.payer.country !== 'BR') ||
  has(c.root, 'interm/end/endExt') ||
  has(c.root, 'serv/locPrest/cPaisPrestacao')

// Construction subitems (obra), and those of them where imovel is refused.
const WORKS = ['070201', '070202', '070401', '070501', '070502', '070601', '070602', '070701', '070801', '071701', '071901']
const OBRA = [...WORKS, '141403', '141404']
const ANY = '990101' // "serviços sem a incidência", allowed obra and atvEvento
const REAL_ESTATE_OPS = ['020101', '020201', '020301']
// LC 116 items with tpOper: 25.05, 15.09, 17.12, 10.05.
const TP_OPER_ITEMS = ['2505', '1509', '1712', '1005']

export const RULES = [
  // Header
  { path: 'cMotivoEmisTI', codes: 'E0029', when: (c) => ['2', '3'].includes(tpEmit(c)) },
  {
    path: 'chNFSeRej', codes: 'E0034',
    when: (c) => ['2', '3'].includes(tpEmit(c)) && at(c.root, 'cMotivoEmisTI') === '4', required: () => true
  },
  { path: 'subst/xMotivo', codes: 'E0078', required: (c, v) => v.cMotivo === '99' },
  // Intermediary
  { path: 'interm/xNome', codes: 'E0292', required: (c, v) => 'NIF' in v },
  // Service
  {
    path: 'serv/cServ/cNBS', codes: 'E0318 E0320 E0322',
    required: (c) => abroad(c) || has(c.root, 'IBSCBS')
  },
  {
    path: 'serv/comExt', codes: 'E0330 E0331',
    required: (c) => abroad(c) || (tpEmit(c) === '1' && tribISSQN(c) === '3')
  },
  { path: 'serv/comExt/nDI', codes: 'E0352 E0354', when: (c, v) => v.movTempBens !== '1', required: (c, v) => v.movTempBens === '2' },
  { path: 'serv/comExt/nRE', codes: 'E0354 E0356', when: (c, v) => v.movTempBens !== '1', required: (c, v) => v.movTempBens === '3' },
  {
    path: 'serv/obra', codes: 'E0370 E0372',
    when: (c) => OBRA.includes(cTribNac(c)) || cTribNac(c) === ANY, required: (c) => OBRA.includes(cTribNac(c))
  },
  {
    path: 'serv/atvEvento', codes: 'E0390 E0392',
    when: (c) => cTribNac(c).startsWith('12') || cTribNac(c) === ANY, required: (c) => cTribNac(c).startsWith('12')
  },
  // Amounts
  { path: 'valores/vServPrest/vReceb', codes: 'E0423 E0424', when: (c) => tpEmit(c) === '3', required: () => true },
  { path: 'valores/vDedRed', codes: 'E0435 E0436 E0438', when: (c) => taxable(c) && !mei(c) && !specialRegime(c) },
  { path: 'xDescOutDed', codes: 'E0468 E0470', when: (c, v) => v.tpDedRed === '99', required: () => true },
  // ISSQN
  { path: 'valores/trib/tribMun/cPaisResult', codes: 'E0590 E0591', when: (c) => tribISSQN(c) === '3' },
  { path: 'valores/trib/tribMun/tpImunidade', codes: 'E0592', when: (c) => tribISSQN(c) === '2', required: () => true },
  { path: 'valores/trib/tribMun/exigSusp', codes: 'E0585', when: taxable },
  { path: 'valores/trib/tribMun/BM', codes: 'E0533 E0534 E0535', when: (c) => taxable(c) && !mei(c) && !specialRegime(c) },
  {
    path: 'valores/trib/tribMun/tpRetISSQN', codes: 'E0580 E0583 E0588',
    when: (c) => taxable(c) && !mei(c) && !specialRegime(c), required: () => true, otherwise: '1'
  },
  {
    path: 'valores/trib/tribMun/pAliq', codes: 'E0600 E0602 E0604 E0617 E0619 E0621 E0625 E0628 E0631 E0635 E0640',
    when: rateAsked, required: () => true
  },
  // Federal taxes
  { path: 'valores/trib/tribFed', codes: 'E0675 E0676', when: (c) => !mei(c) },
  {
    path: 'valores/trib/tribFed/vRetCSLL', codes: 'E0720 E0724',
    when: (c, v) => at(v, 'piscofins/tpRetPisCofins') !== '0',
    required: (c, v) => !['0', '2', undefined].includes(at(v, 'piscofins/tpRetPisCofins'))
  },
  // IBS and CBS
  {
    path: 'IBSCBS/tpOper', codes: 'E0903 E0904',
    when: (c, v) => 'tpEnteGov' in v || TP_OPER_ITEMS.includes(cTribNac(c).slice(0, 4)), required: () => true
  },
  { path: 'IBSCBS/gRefNFSe', codes: 'E0905 E0906', when: (c, v) => ['2', '3'].includes(v.tpOper), required: () => true },
  { path: 'dest', codes: 'E0910', when: (c, v) => v.indDest === '1', required: () => true },
  {
    path: 'IBSCBS/imovel', codes: 'E0928 E0931 E0932',
    when: (c) => !WORKS.includes(cTribNac(c)) && REAL_ESTATE_OPS.includes(cIndOp(c)), required: () => true
  },
  { path: 'xTpReeRepRes', codes: 'E0952', when: (c, v) => v.tpReeRepRes === '99', required: () => true }
]

const matches = (path, rulePath) => path === rulePath || path.endsWith(`/${rulePath}`)

// {shown, required, otherwise?, rule} for the element at `path`, whose
// group holds `values`.
export function ruleState(path, values, ctx) {
  const rule = RULES.find((r) => matches(path, r.path)) ?? null
  if (!rule) return { shown: true, required: false, rule }
  const c = { root: {}, ...ctx }
  const v = values ?? {}
  const shown = rule.when ? Boolean(rule.when(c, v)) : true
  const state = { shown, required: shown && Boolean(rule.required?.(c, v)), rule }
  if (!shown && rule.otherwise !== undefined) state.otherwise = rule.otherwise
  return state
}
