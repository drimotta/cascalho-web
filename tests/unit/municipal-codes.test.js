// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest'
import { municipalServiceCodes } from '../../src/lib/municipal-codes.js'

describe('the municipal service codes an identity used before', () => {
  it('asks the server by identity and national code, naming the municipality', async () => {
    const api = { get: vi.fn().mockResolvedValue({ municipal_service_codes: [
      { code: '001', description: 'Desenvolvimento de software', municipality_code: '3106200' },
      { code: '007', description: null, municipality_code: null }
    ] }) }
    expect(await municipalServiceCodes(api, 4, '010101')).toEqual([
      { code: '001', name: 'Desenvolvimento de software', detail: 'Belo Horizonte' },
      { code: '007', name: '', detail: undefined }
    ])
    expect(api.get).toHaveBeenCalledWith('/municipal_service_codes', { query: { identity_id: 4, c_trib_nac: '010101' } })
  })

  it('has none to offer without an identity or a national code', async () => {
    const api = { get: vi.fn() }
    expect(await municipalServiceCodes(api, null, '010101')).toEqual([])
    expect(await municipalServiceCodes(api, 4, '')).toEqual([])
    expect(api.get).not.toHaveBeenCalled()
  })
})
