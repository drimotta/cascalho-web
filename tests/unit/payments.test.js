// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeApi, flushPromises, identity, mountView, payer } from './helpers.js'

const services = vi.hoisted(() => ({ api: null, agent: {} }))
vi.mock('../../src/services.js', () => services)

import PaymentsView from '../../src/views/PaymentsView.vue'

const parties = { identity: { id: 1, name: 'Drimotta' }, payer: { id: 5, name: 'Example Corp' } }
const lone = { id: 10, date: '2026-12-10', status: 'missing_nfse', ...parties,
  invoice: { id: 3, number: 12, currency: 'USD', total_cents: 550000, due_on: '2026-12-10' }, fiscal_statement: null }
const half = { id: 11, date: '2026-11-01', status: 'missing_invoice', ...parties, invoice: null,
  fiscal_statement: { id: 4, dps_id: 'DPS1', status: 'authorized', competence: '2026-11-01', amount: '5500.00', nfse_number: 12 } }
const other = { ...half, id: 12, payer: { id: 6, name: 'Someone else' } }

describe('the payments', () => {
  let queries
  beforeEach(() => {
    queries = []
    services.api = fakeApi({
      'GET /identities': { identities: [identity(1, 'Drimotta')] },
      'GET /payers': { payers: [payer(5, 'Example Corp'), payer(6, 'Someone else')] },
      'GET /payments': (query) => { queries.push(query); return { payments: [lone, half, other] } },
      'GET /payments/10': { payment: { ...lone, invoice: { ...lone.invoice, items: [{ description: 'Consulting', unit_price_cents: 550000, quantity: 1, discount_cents: 0 }] } } },
      'GET /payments/11': { payment: { ...half, fiscal_statement: { ...half.fiscal_statement, environment: 'staging', chave_acesso: 'KEY1', danfse: false } } },
      'POST /payments/10/combine': { payment: { ...lone, status: 'complete', fiscal_statement: half.fiscal_statement } }
    })
  })

  it('lists them with their parties and status', async () => {
    const { wrapper } = await mountView(PaymentsView)
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(3)
    expect(rows[0].text()).toContain('2026-12-10')
    expect(rows[0].text()).toContain('Example Corp')
    expect(rows[0].text()).toContain('Missing NFS-e')
    expect(rows[0].text()).toContain('Invoice #12')
  })

  it('filters by month, identity, payer and status', async () => {
    const { wrapper } = await mountView(PaymentsView)
    await wrapper.find('input[name=month]').setValue('2026-11')
    await wrapper.find('select[name=status]').setValue('missing_invoice')
    await wrapper.find('select[name=payer_id]').setValue('5')
    await flushPromises()
    expect(queries.at(-1)).toEqual({ month: '2026-11', identity_id: '', payer_id: '5', status: 'missing_invoice' })
  })

  it('shows a payment\'s details', async () => {
    const { wrapper } = await mountView(PaymentsView)
    await wrapper.findAll('tbody tr')[0].find('button.details').trigger('click')
    await flushPromises()
    expect(wrapper.find('.modal').text()).toContain('Consulting')
    expect(wrapper.find('.modal a.download').attributes('href')).toBe('/api/invoices/3/pdf')
  })

  it('offers to fetch a DANFSe the agent could not', async () => {
    services.agent = { danfse: vi.fn().mockResolvedValue('UERG') }
    services.api.put = vi.fn().mockResolvedValue({ fiscal_statement: { id: 4, status: 'authorized', danfse: true } })
    const { wrapper } = await mountView(PaymentsView)
    await wrapper.findAll('tbody tr')[1].find('button.details').trigger('click')
    await flushPromises()
    expect(wrapper.find('.modal a.danfse').exists()).toBe(false)
    await wrapper.find('.modal button.fetch-danfse').trigger('click')
    await flushPromises()
    expect(services.agent.danfse).toHaveBeenCalledWith({ environment: 'staging', chave_acesso: 'KEY1', cnpj: '12345678000195' })
    expect(services.api.put).toHaveBeenCalledWith('/fiscal_statements/4/danfse', { danfse_pdf_b64: 'UERG' })
    expect(wrapper.find('.modal a.danfse').attributes('href')).toBe('/api/fiscal_statements/4/danfse')
  })

  it('combines a half with another half of the same parties', async () => {
    const { wrapper } = await mountView(PaymentsView)
    expect(wrapper.findAll('tbody tr')[0].find('button.combine').exists()).toBe(true)
    await wrapper.findAll('tbody tr')[0].find('button.combine').trigger('click')
    await flushPromises()
    const choices = wrapper.findAll('.modal input[type=radio]')
    expect(choices.map((c) => c.element.value)).toEqual(['11'])
    await choices[0].setValue()
    await wrapper.find('.modal form').trigger('submit')
    await flushPromises()
    expect(services.api.post).toHaveBeenCalledWith('/payments/10/combine', { payment_id: 11 })
    expect(wrapper.find('.modal').exists()).toBe(false)
  })
})
