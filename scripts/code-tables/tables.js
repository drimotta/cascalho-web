// SPDX-License-Identifier: AGPL-3.0-only
// The official tables, as downloaded, as the code lists the NFS-e form
// searches: [code, name, detail?] each.

const clean = (text) => (text ?? '').replace(/\s+/g, ' ').trim()
const byName = (a, b) => a[1].localeCompare(b[1], 'pt-BR') || a[0].localeCompare(b[0])
const byCode = (a, b) => a[0].localeCompare(b[0])

// servicodados.ibge.gov.br/api/v1/localidades/municipios. A municipality
// created after the micro- and mesoregions were retired has none, so the
// state comes from the immediate region, which all have.
export function municipalities(api) {
  return api
    .map((m) => [String(m.id), clean(m.nome), m['regiao-imediata']?.['regiao-intermediaria']?.UF?.sigla ?? m.microrregiao.mesorregiao.UF.sigla])
    .sort(byName)
}

// Anexo B, sheet LISTA.SERV.NAC.: the rows with a código de tributação
// nacional; the others are the headings of an item or subitem.
export function services(rows) {
  return rows
    .filter((r) => /^\d+$/.test(clean(r.A)))
    .map((r) => [clean(r.A).padStart(6, '0'), clean(r.E)])
    .sort(byCode)
}

// Anexo B, sheet LISTA.NBS_v2.0: the nine-digit codes (1.1502.10.00); the
// shorter ones are headings.
export function nbs(rows) {
  return rows
    .map((r) => [clean(r.A).replace(/\D/g, ''), clean(r.B)])
    .filter(([code]) => /^\d{9}$/.test(code))
    .sort(byCode)
}

// Anexo C: column G the code, D the kind of supply (merged down the rows
// of its codes), then H, where it takes place.
export function indOps(rows) {
  let supply = ''
  const out = []
  for (const r of rows) {
    if (clean(r.D)) supply = clean(r.D)
    if (/^\d{6}$/.test(clean(r.G))) out.push([clean(r.G), `${supply}: ${clean(r.H)}`])
  }
  return out.sort(byCode)
}

// The RFB's open data (calculadora de tributos), situacoes-tributarias/cbs-ibs.
export function situations(api) {
  return api.map((s) => [s.codigo, clean(s.descricao)]).sort(byCode)
}

export function classTribs(api) {
  return api.flatMap((s) => s.classificacoesTributarias.map((c) => [c.codigo, clean(c.descricao)])).sort(byCode)
}
