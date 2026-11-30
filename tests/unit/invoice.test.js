// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../src/lib/api.js'
import { fakeApi, flushPromises, identity, mountView, payer } from './helpers.js'

const services = vi.hoisted(() => ({ api: null, agent: {} }))
vi.mock('../../src/services.js', () => services)

import InvoiceNewView from '../../src/views/InvoiceNewView.vue'

describe('a new invoice', () => {
  beforeEach(() => {
    services.api = fakeApi({
      'GET /identities': { identities: [identity(1, 'Drimotta')] },
      'GET /payers': { payers: [payer(5, 'Example Corp')] },
      'POST /invoices': (body) => body.due_on
        ? { invoice: { id: 3, number: 12 } }
        : new ApiError(422, 'invalid', 'Invalid', { due_on: [{ code: 'invalid_date', message: 'Not a date.' }] })
    })
  })

  async function fill(wrapper) {
    await wrapper.find('select[name=currency]').setValue('USD')
    await wrapper.find('input[name="items[0].description"]').setValue('Consulting')
    await wrapper.find('input[name="items[0].unit_price"]').setValue('5500')
    await wrapper.find('input[name="items[0].quantity"]').setValue('2')
    await wrapper.find('button.add-item').trigger('click')
    await wrapper.find('input[name="items[1].description"]').setValue('Support')
    await wrapper.find('input[name="items[1].unit_price"]').setValue('100.50')
    await wrapper.find('input[name="items[1].discount"]').setValue('0.50')
  }

  it('totals the items as they are typed; the due date starts empty', async () => {
    const { wrapper } = await mountView(InvoiceNewView)
    expect(wrapper.find('input[name=due_on]').element.value).toBe('')
    await fill(wrapper)
    expect(wrapper.find('.total').text()).toContain('$11,100.00')
  })

  it('sends the items in cents with the only identity and payer', async () => {
    const { wrapper } = await mountView(InvoiceNewView)
    await fill(wrapper)
    await wrapper.find('input[name=due_on]').setValue('2026-12-10')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(services.api.post).toHaveBeenCalledWith('/invoices', {
      identity_id: 1, payer_id: 5, currency: 'USD', due_on: '2026-12-10', notes: '',
      items: [
        { description: 'Consulting', unit_price_cents: 550000, quantity: 2, discount_cents: 0 },
        { description: 'Support', unit_price_cents: 10050, quantity: 1, discount_cents: 50 }
      ]
    })
    expect(wrapper.text()).toContain('Invoice #12 created.')
    expect(wrapper.find('a.download').attributes('href')).toBe('/api/invoices/3/pdf')
  })

  it('shows the server\'s objection next to its field', async () => {
    const { wrapper } = await mountView(InvoiceNewView)
    await fill(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.field-error').text()).toBe('Not a date.')
  })
})
