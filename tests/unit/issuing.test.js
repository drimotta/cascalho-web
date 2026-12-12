// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest'
import { fetchDanfse, issue, recover, settle } from '../../src/lib/issuing.js'
import { AgentError } from '../../src/lib/agent.js'
import { ApiError } from '../../src/lib/api.js'

const statement = { id: 7, dps_id: 'DPS7', environment: 'staging', xml: '<DPS/>' }

function fakes(agentResult) {
  const api = { post: vi.fn().mockResolvedValue({ fiscal_statement: { id: 7, status: 'x' } }), get: vi.fn() }
  const agent = {
    issue: vi.fn(agentResult),
    settle: vi.fn(agentResult),
    forget: vi.fn().mockResolvedValue({}),
    journal: vi.fn()
  }
  return { api, agent }
}

describe('issuing a statement', () => {
  it('records an authorized NFS-e with its documents, then clears the journal', async () => {
    const { api, agent } = fakes(async () => ({ dps_id: 'DPS7', chave_acesso: 'K1', nfse_xml: '<NFSe/>', pdf_b64: 'UERG', signed_xml: '<S/>' }))
    const result = await issue({ api, agent, statement })
    expect(agent.issue).toHaveBeenCalledWith('staging', '<DPS/>')
    expect(api.post).toHaveBeenCalledWith('/fiscal_statements/7/outcome', {
      status: 'authorized', chave_acesso: 'K1', nfse_xml: '<NFSe/>', danfse_pdf_b64: 'UERG', signed_xml: '<S/>'
    })
    expect(agent.forget).toHaveBeenCalledWith('DPS7')
    expect(result.outcome).toBe('authorized')
  })

  it('records a rejection with the RFB messages', async () => {
    const { api, agent } = fakes(async () => { throw new AgentError('rejected', 'x', { dps_id: 'DPS7', signed_xml: '<S/>', messages: ['E1'] }) })
    const result = await issue({ api, agent, statement })
    expect(api.post).toHaveBeenCalledWith('/fiscal_statements/7/outcome', { status: 'rejected', messages: ['E1'], signed_xml: '<S/>' })
    expect(agent.forget).toHaveBeenCalledWith('DPS7')
    expect(result).toMatchObject({ outcome: 'rejected', messages: ['E1'] })
  })

  it('records an unknown outcome and keeps the journal entry for the lookup', async () => {
    const { api, agent } = fakes(async () => { throw new AgentError('unknown_outcome', 'x', { dps_id: 'DPS7', signed_xml: '<S/>' }) })
    const result = await issue({ api, agent, statement })
    expect(api.post).toHaveBeenCalledWith('/fiscal_statements/7/outcome', { status: 'unknown', signed_xml: '<S/>' })
    expect(agent.forget).not.toHaveBeenCalled()
    expect(result.outcome).toBe('unknown')
  })

  it('records nothing when nothing was signed', async () => {
    for (const code of ['agent_not_running', 'pin', 'pin_locked', 'certificate_mismatch', 'cancelled', 'token']) {
      const { api, agent } = fakes(async () => { throw new AgentError(code, code) })
      const error = await issue({ api, agent, statement }).catch((e) => e)
      expect(error.code).toBe(code)
      expect(api.post).not.toHaveBeenCalled()
    }
  })
})

describe('settling', () => {
  it('looks the DPS up and records what the RFB says', async () => {
    const { api, agent } = fakes(async () => ({ dps_id: 'DPS7', chave_acesso: 'K1', nfse_xml: '<NFSe/>', signed_xml: '<S/>' }))
    const result = await settle({ api, agent, statement })
    expect(agent.settle).toHaveBeenCalledWith('DPS7')
    expect(api.post.mock.calls[0][1].status).toBe('authorized')
    expect(result.outcome).toBe('authorized')
  })
})

describe('recovering after a closed tab', () => {
  it('records what the journal knows and clears what the server has', async () => {
    const { api, agent } = fakes()
    agent.journal.mockResolvedValue([
      { dps_id: 'DPS1', status: 'authorized', chave_acesso: 'K1', nfse_xml: '<NFSe/>', signed_xml: '<S1/>' },
      { dps_id: 'DPS2', status: 'unknown', signed_xml: '<S2/>' },
      { dps_id: 'DPS3', status: 'rejected', messages: ['E'], signed_xml: '<S3/>' },
      { dps_id: 'DPS9', status: 'authorized', signed_xml: '<S9/>' }
    ])
    api.get.mockResolvedValue({ fiscal_statements: [
      { id: 1, dps_id: 'DPS1', status: 'built' },
      { id: 2, dps_id: 'DPS2', status: 'built' },
      { id: 3, dps_id: 'DPS3', status: 'rejected' }
    ] })
    const recovered = await recover({ api, agent })
    expect(api.post.mock.calls.map((c) => [c[0], c[1].status])).toEqual([
      ['/fiscal_statements/1/outcome', 'authorized'],
      ['/fiscal_statements/2/outcome', 'unknown']
    ])
    expect(agent.forget.mock.calls.map((c) => c[0])).toEqual(['DPS1', 'DPS3'])
    expect(recovered).toEqual(['DPS1', 'DPS2'])
  })

  it('clears an entry the server already settled', async () => {
    const { api, agent } = fakes()
    agent.journal.mockResolvedValue([{ dps_id: 'DPS1', status: 'authorized', chave_acesso: 'K1', nfse_xml: '<N/>' }])
    api.get.mockResolvedValue({ fiscal_statements: [{ id: 1, dps_id: 'DPS1', status: 'unknown' }] })
    api.post.mockRejectedValue(new ApiError(409, 'already_settled', 'x'))
    await recover({ api, agent })
    expect(agent.forget).toHaveBeenCalledWith('DPS1')
  })
})

describe('fetching a DANFSe again', () => {
  it('asks the agent for it and stores it with the statement', async () => {
    const authorized = { id: 7, environment: 'staging', chave_acesso: '3'.repeat(50), status: 'authorized', danfse: false }
    const api = { put: vi.fn().mockResolvedValue({ fiscal_statement: { ...authorized, danfse: true } }) }
    const agent = { danfse: vi.fn().mockResolvedValue('UERG') }
    const saved = await fetchDanfse({ api, agent, statement: authorized, cnpj: '12345678000195' })
    expect(agent.danfse).toHaveBeenCalledWith({ environment: 'staging', chave_acesso: '3'.repeat(50), cnpj: '12345678000195' })
    expect(api.put).toHaveBeenCalledWith('/fiscal_statements/7/danfse', { danfse_pdf_b64: 'UERG' })
    expect(saved.danfse).toBe(true)
  })
})
