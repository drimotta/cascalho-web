// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentError, createAgent } from '../../src/lib/agent.js'

function storage() {
  const data = {}
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v }, removeItem: (k) => { delete data[k] }, data }
}

function reply(status, body) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status })
}

describe('agent', () => {
  let store, fetch, agent
  beforeEach(() => {
    store = storage()
    fetch = vi.fn()
    agent = createAgent({ fetch, storage: store })
  })

  it('says the agent is not running when nothing answers', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await agent.status()).toEqual({ running: false })
    const error = await agent.issue('staging', '<DPS/>').catch((e) => e)
    expect(error).toBeInstanceOf(AgentError)
    expect(error.code).toBe('agent_not_running')
  })

  it('pairs first, keeps the token, and sends it', async () => {
    fetch
      .mockResolvedValueOnce(reply(200, { version: '0.1.0', paired: false }))
      .mockResolvedValueOnce(reply(200, { token: 'T1' }))
      .mockResolvedValueOnce(reply(200, { dps_id: 'DPS1', chave_acesso: 'K1' }))
    const issued = await agent.issue('staging', '<DPS/>')
    expect(issued.chave_acesso).toBe('K1')
    expect(store.data['nfse-agent-token']).toBe('T1')
    const [url, init] = fetch.mock.calls[2]
    expect(url).toBe('http://127.0.0.1:1917/v1/issue')
    expect(init.headers.Authorization).toBe('Bearer T1')
    expect(JSON.parse(init.body)).toEqual({ environment: 'staging', unsigned_xml: '<DPS/>' })
  })

  it('pairs again once when the agent forgot the token', async () => {
    store.setItem('nfse-agent-token', 'OLD')
    fetch
      .mockResolvedValueOnce(reply(200, { paired: true }))
      .mockResolvedValueOnce(reply(401, { error: { code: 'unpaired', message: 'pair' } }))
      .mockResolvedValueOnce(reply(200, { token: 'NEW' }))
      .mockResolvedValueOnce(reply(200, { entries: [] }))
    expect(await agent.journal()).toEqual([])
    expect(store.data['nfse-agent-token']).toBe('NEW')
  })

  it('keeps the signed DPS of a failed issue', async () => {
    store.setItem('nfse-agent-token', 'T1')
    fetch
      .mockResolvedValueOnce(reply(200, { paired: true }))
      .mockResolvedValueOnce(reply(504, { error: { code: 'unknown_outcome', message: 'look it up' }, dps_id: 'DPS1', signed_xml: '<DPS>s</DPS>' }))
    const error = await agent.issue('staging', '<DPS/>').catch((e) => e)
    expect(error.code).toBe('unknown_outcome')
    expect(error.dpsId).toBe('DPS1')
    expect(error.signedXml).toBe('<DPS>s</DPS>')
  })

  it('reads the error codes the dialogs can end with', async () => {
    store.setItem('nfse-agent-token', 'T1')
    for (const code of ['pin', 'certificate_mismatch', 'token', 'cancelled']) {
      fetch
        .mockResolvedValueOnce(reply(200, { paired: true }))
        .mockResolvedValueOnce(reply(403, { error: { code, message: code } }))
      const error = await agent.issue('staging', '<DPS/>').catch((e) => e)
      expect(error.code).toBe(code)
    }
  })

  it('settles and forgets journal entries', async () => {
    store.setItem('nfse-agent-token', 'T1')
    fetch
      .mockResolvedValueOnce(reply(200, { paired: true }))
      .mockResolvedValueOnce(reply(200, { chave_acesso: 'K1' }))
      .mockResolvedValueOnce(reply(200, { paired: true }))
      .mockResolvedValueOnce(reply(204))
    expect((await agent.settle('DPS1')).chave_acesso).toBe('K1')
    await agent.forget('DPS1')
    expect(fetch.mock.calls[3][0]).toBe('http://127.0.0.1:1917/v1/journal/DPS1')
    expect(fetch.mock.calls[3][1].method).toBe('DELETE')
  })

  it('asks whether a municipality has a service code, with the card', async () => {
    store.setItem('nfse-agent-token', 'T1')
    const answer = { service: '01.01.01.001', found: true, incidence: 'SIM', rate: 5, valid_from: '2023-01-02', valid_to: null, message: 'ok' }
    fetch.mockResolvedValueOnce(reply(200, { paired: true })).mockResolvedValueOnce(reply(200, answer))
    const query = { environment: 'staging', municipality: '3106200', c_trib_nac: '010101', c_trib_mun: '001', date: '2026-12-01', cnpj: '12345678000195' }
    expect(await agent.municipalRate(query)).toEqual(answer)
    const [url, init] = fetch.mock.calls[1]
    expect(url).toBe('http://127.0.0.1:1917/v1/municipal_rate')
    expect(JSON.parse(init.body)).toEqual(query)
  })

  it('fetches an NFS-e\'s DANFSe again, with the card', async () => {
    store.setItem('nfse-agent-token', 'T1')
    fetch.mockResolvedValueOnce(reply(200, { paired: true })).mockResolvedValueOnce(reply(200, { pdf_b64: 'UERG' }))
    const query = { environment: 'staging', chave_acesso: '3'.repeat(50), cnpj: '12345678000195' }
    expect(await agent.danfse(query)).toBe('UERG')
    const [url, init] = fetch.mock.calls[1]
    expect(url).toBe('http://127.0.0.1:1917/v1/danfse')
    expect(JSON.parse(init.body)).toEqual(query)
  })
})
