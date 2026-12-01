// SPDX-License-Identifier: AGPL-3.0-only
// The municipal service codes (cTribMun) an identity's NFS-e took before
// for a national code, as the server remembers them, ready for a
// CodeCombobox: no API lists the codes a municipality accepts.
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
