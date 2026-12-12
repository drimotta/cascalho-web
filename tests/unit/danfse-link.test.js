// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest'
import { fakeApi, flushPromises, mountView } from './helpers.js'
import { AgentError } from '../../src/lib/agent.js'

const services = vi.hoisted(() => ({ api: null, agent: {} }))
vi.mock('../../src/services.js', () => services)

import DanfseLink from '../../src/components/DanfseLink.vue'

const CHAVE = '3'.repeat(50)
const authorized = { id: 7, environment: 'staging', status: 'authorized', chave_acesso: CHAVE }

function mountLink(statement, agentDanfse = vi.fn().mockResolvedValue('UERG')) {
  services.api = fakeApi({ 'PUT /fiscal_statements/7/danfse': { fiscal_statement: { ...statement, danfse: true } } })
  services.agent = { danfse: agentDanfse }
  return mountView(DanfseLink, { props: { statement, cnpj: '12345678000195' } })
}

describe('the DANFSe of a statement', () => {
  it('links to the stored PDF', async () => {
    const { wrapper } = await mountLink({ ...authorized, danfse: true })
    expect(wrapper.find('a.danfse').attributes('href')).toBe('/api/fiscal_statements/7/danfse')
    expect(wrapper.find('button.fetch-danfse').exists()).toBe(false)
  })

  it('fetches one the agent could not, then links to it', async () => {
    const { wrapper } = await mountLink({ ...authorized, danfse: false })
    expect(wrapper.find('a.danfse').exists()).toBe(false)
    expect(wrapper.text()).toContain('could not be fetched')
    await wrapper.find('button.fetch-danfse').trigger('click')
    await flushPromises()
    expect(services.agent.danfse).toHaveBeenCalledWith({ environment: 'staging', chave_acesso: CHAVE, cnpj: '12345678000195' })
    expect(services.api.put).toHaveBeenCalledWith('/fiscal_statements/7/danfse', { danfse_pdf_b64: 'UERG' })
    expect(wrapper.find('a.danfse').exists()).toBe(true)
    expect(wrapper.emitted('fetched')[0][0].danfse).toBe(true)
  })

  it('says why fetching failed', async () => {
    const failing = vi.fn().mockRejectedValue(new AgentError('agent_not_running', 'x'))
    const { wrapper } = await mountLink({ ...authorized, danfse: false }, failing)
    await wrapper.find('button.fetch-danfse').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain('The agent is not running')
    expect(wrapper.find('a.danfse').exists()).toBe(false)
  })

  it('shows nothing for a statement that is not authorized', async () => {
    const { wrapper } = await mountLink({ ...authorized, status: 'rejected', danfse: false })
    expect(wrapper.find('a.danfse').exists()).toBe(false)
    expect(wrapper.find('button.fetch-danfse').exists()).toBe(false)
  })
})
