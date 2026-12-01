// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest'
import { checkMunicipalCode, municipalServiceCodes } from '../../src/lib/municipal-codes.js'
import { AgentError } from '../../src/lib/agent.js'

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

describe('checking a municipal service code with the municipality', () => {
  const query = { environment: 'staging', municipality: '3106200', cTribNac: '010101', cTribMun: '001', date: '2026-12-01', cnpj: '12345678000195' }

  it('asks the agent and says the rate when the municipality has the code', async () => {
    const agent = { municipalRate: vi.fn().mockResolvedValue({ found: true, incidence: 'SIM', rate: 5, valid_from: '2023-01-02', message: 'ok' }) }
    expect(await checkMunicipalCode(agent, query)).toEqual({ state: 'accepted', rate: 5, incidence: true })
    expect(agent.municipalRate).toHaveBeenCalledWith({
      environment: 'staging', municipality: '3106200', c_trib_nac: '010101', c_trib_mun: '001', date: '2026-12-01', cnpj: '12345678000195'
    })
  })

  it('says when the municipality has no such code, or no ISS is due', async () => {
    const missing = { municipalRate: vi.fn().mockResolvedValue({ found: false, message: 'Sem alíquota.' }) }
    expect(await checkMunicipalCode(missing, query)).toEqual({ state: 'unknown_code' })
    const exempt = { municipalRate: vi.fn().mockResolvedValue({ found: true, incidence: 'NAO', rate: null }) }
    expect(await checkMunicipalCode(exempt, query)).toEqual({ state: 'accepted', rate: null, incidence: false })
  })

  it('cannot check without the agent, the card or what to ask, and never stops the NFS-e for it', async () => {
    const down = { municipalRate: vi.fn().mockRejectedValue(new AgentError('agent_not_running', '')) }
    expect(await checkMunicipalCode(down, query)).toEqual({ state: 'unavailable', reason: 'agent_not_running' })
    const failing = { municipalRate: vi.fn().mockRejectedValue(new AgentError('network', 'HTTP 404')) }
    expect(await checkMunicipalCode(failing, query)).toEqual({ state: 'unavailable', reason: 'network' })
    const unused = { municipalRate: vi.fn() }
    expect(await checkMunicipalCode(unused, { ...query, municipality: '' })).toEqual({ state: 'unavailable', reason: 'no_municipality' })
    expect(unused.municipalRate).not.toHaveBeenCalled()
  })
})
