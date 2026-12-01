// SPDX-License-Identifier: AGPL-3.0-only
// The municipal service codes (cTribMun): those an identity's NFS-e took
// before for a national code, as the server remembers them, ready for a
// CodeCombobox (no API lists the codes a municipality accepts); and
// checking one with the municipality's parameters on ADN, through the
// agent and the card.
import { loadTable } from './code-tables.js'

// The codes used before need the identity, ADN's the municipality.
// The entries for a CodeCombobox, with `adn` (when the municipality was
// looked up there: {fetched_at, agreement, stale}). A code ADN gave is
// named by its rate until a NFS-e names it.
export async function municipalServiceCodes(api, identityId, cTribNac, municipality = '', locale = 'pt-BR') {
  if (!cTribNac || (!identityId && !municipality)) return Object.assign([], { adn: null })
  const query = { c_trib_nac: cTribNac }
  if (identityId) query.identity_id = identityId
  if (municipality) query.municipality = municipality
  const [{ municipal_service_codes: codes, adn = null }, towns] = await Promise.all([
    api.get('/municipal_service_codes', { query }),
    loadTable('municipalities')
  ])
  const percent = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const entries = codes.map((c) => {
    const parts = [towns.find((t) => t.code === c.municipality_code)?.name, c.rate == null ? null : `ISS ${percent.format(c.rate)}%`].filter(Boolean)
    return { code: c.code, name: c.description ?? '', detail: parts.length ? parts.join(' · ') : undefined, rate: c.rate ?? undefined }
  })
  return Object.assign(entries, { adn })
}

// Asks the agent (one PIN) for the municipality's codes under the
// cTribNac on ADN, and keeps them on the server: {state: 'found', count}
// or {state: 'unavailable', reason}.
export async function findMunicipalCodes(agent, api, { environment, municipality, cTribNac, date, cnpj }) {
  if (!municipality) return { state: 'unavailable', reason: 'no_municipality' }
  try {
    const found = await agent.municipalCodes({ environment, municipality, c_trib_nac: cTribNac, date, cnpj })
    await api.post('/municipal_code_lists', { municipality, c_trib_nac: cTribNac, ...found })
    return { state: 'found', count: found.codes.length }
  } catch (e) {
    return { state: 'unavailable', reason: e.code ?? 'error' }
  }
}

// {state: 'accepted', rate, incidence} | {state: 'unknown_code'} |
// {state: 'unavailable', reason}: a check never stops the NFS-e, so every
// failure is only "could not check".
export async function checkMunicipalCode(agent, { environment, municipality, cTribNac, cTribMun, date, cnpj }) {
  if (!municipality) return { state: 'unavailable', reason: 'no_municipality' }
  try {
    const r = await agent.municipalRate({
      environment, municipality, c_trib_nac: cTribNac, c_trib_mun: cTribMun, date, cnpj
    })
    if (!r.found) return { state: 'unknown_code' }
    return { state: 'accepted', rate: r.rate ?? null, incidence: r.incidence === 'SIM' }
  } catch (e) {
    return { state: 'unavailable', reason: e.code ?? 'error' }
  }
}
