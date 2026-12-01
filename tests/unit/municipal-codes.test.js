// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest'
import { checkMunicipalCode, findMunicipalCodes, municipalServiceCodes } from '../../src/lib/municipal-codes.js'
import { AgentError } from '../../src/lib/agent.js'

describe('the municipal service codes an identity used before', () => {
  it('asks the server by identity and national code, naming the municipality', async () => {
    const api = { get: vi.fn().mockResolvedValue({ municipal_service_codes: [
      { code: '001', description: 'Desenvolvimento de software', municipality_code: '3106200' },
      { code: '007', description: null, municipality_code: null }
    ] }) }
    expect([...await municipalServiceCodes(api, 4, '010101')]).toEqual([
      { code: '001', name: 'Desenvolvimento de software', detail: 'Belo Horizonte', rate: undefined },
      { code: '007', name: '', detail: undefined, rate: undefined }
    ])
    expect(api.get).toHaveBeenCalledWith('/municipal_service_codes', { query: { identity_id: 4, c_trib_nac: '010101' } })
  })

  it('has none to offer without an identity or a national code', async () => {
    const api = { get: vi.fn() }
    expect([...await municipalServiceCodes(api, null, '010101')]).toEqual([])
    expect([...await municipalServiceCodes(api, 4, '')]).toEqual([])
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

describe('finding a municipality\'s codes on ADN', () => {
  const query = { environment: 'staging', municipality: '3106200', cTribNac: '010101', date: '2026-12-01', cnpj: '12345678000195' }

  it('asks the agent once, and keeps what it found on the server', async () => {
    const found = { agreement: { aderenteEmissorNacional: 1 }, codes: [{ code: '001', rate: 5, incidence: 'SIM' }] }
    const agent = { municipalCodes: vi.fn().mockResolvedValue(found) }
    const api = { post: vi.fn().mockResolvedValue({}) }
    expect(await findMunicipalCodes(agent, api, query)).toEqual({ state: 'found', count: 1 })
    expect(agent.municipalCodes).toHaveBeenCalledWith({ environment: 'staging', municipality: '3106200', c_trib_nac: '010101', date: '2026-12-01', cnpj: '12345678000195' })
    expect(api.post).toHaveBeenCalledWith('/municipal_code_lists', { municipality: '3106200', c_trib_nac: '010101', ...found })
  })

  it('says why it could not', async () => {
    const agent = { municipalCodes: vi.fn().mockRejectedValue(new AgentError('cancelled', '')) }
    expect(await findMunicipalCodes(agent, { post: vi.fn() }, query)).toEqual({ state: 'unavailable', reason: 'cancelled' })
    expect(await findMunicipalCodes(agent, { post: vi.fn() }, { ...query, municipality: '' })).toEqual({ state: 'unavailable', reason: 'no_municipality' })
  })
})

describe('the codes offered, with what ADN said', () => {
  it('asks for the municipality\'s list too, and names a code ADN found by its rate', async () => {
    const api = { get: vi.fn().mockResolvedValue({
      municipal_service_codes: [
        { code: '001', description: 'Software', municipality_code: '3106200', rate: 5 },
        { code: '003', description: null, municipality_code: '3106200', rate: 2 }
      ],
      adn: { fetched_at: '2026-12-01T10:00:00-03:00', agreement: { aderenteEmissorNacional: 1 }, stale: false }
    }) }
    const result = await municipalServiceCodes(api, 4, '010101', '3106200', 'pt-BR')
    expect(api.get).toHaveBeenCalledWith('/municipal_service_codes', { query: { c_trib_nac: '010101', identity_id: 4, municipality: '3106200' } })
    await municipalServiceCodes(api, null, '010101', '3106200', 'pt-BR')
    expect(api.get).toHaveBeenLastCalledWith('/municipal_service_codes', { query: { c_trib_nac: '010101', municipality: '3106200' } })
    expect(result.map((e) => [e.code, e.name, e.detail, e.rate])).toEqual([
      ['001', 'Software', 'Belo Horizonte · ISS 5,00%', 5],
      ['003', '', 'Belo Horizonte · ISS 2,00%', 2]
    ])
    expect(result.adn.agreement).toEqual({ aderenteEmissorNacional: 1 })
  })
})
