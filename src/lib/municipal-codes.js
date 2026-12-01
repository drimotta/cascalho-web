// SPDX-License-Identifier: AGPL-3.0-only
// The municipal service codes (cTribMun): those an identity's NFS-e took
// before for a national code, as the server remembers them, ready for a
// CodeCombobox (no API lists the codes a municipality accepts); and
// checking one with the municipality's parameters on ADN, through the
// agent and the card.
import { loadTable } from './code-tables.js'

export async function municipalServiceCodes(api, identityId, cTribNac) {
  if (!identityId || !cTribNac) return []
  const [{ municipal_service_codes: codes }, towns] = await Promise.all([
    api.get('/municipal_service_codes', { query: { identity_id: identityId, c_trib_nac: cTribNac } }),
    loadTable('municipalities')
  ])
  return codes.map((c) => ({
    code: c.code,
    name: c.description ?? '',
    detail: towns.find((t) => t.code === c.municipality_code)?.name
  }))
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
