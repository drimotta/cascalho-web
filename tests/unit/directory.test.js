// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../src/lib/api.js'
import { fakeApi, flushPromises, mountView } from './helpers.js'
import { loadTable } from '../../src/lib/code-tables.js'

const services = vi.hoisted(() => ({ api: null, agent: {} }))
vi.mock('../../src/services.js', () => services)

import IdentitiesView from '../../src/views/IdentitiesView.vue'
import PayersView from '../../src/views/PayersView.vue'

describe('identities', () => {
  beforeEach(() => {
    services.api = fakeApi({
      'GET /identities': { identities: [{ id: 2, name: 'Zeta', document: '11222333000181' }, { id: 1, name: 'Alfa', document: '12345678000195', banking: { swift: 'X' }, address: ['A', 'B'] }] },
      'PATCH /identities/1': (body) => ({ identity: { id: 1, ...body } }),
      'POST /identities': new ApiError(422, 'invalid', 'Invalid', { document: [{ code: 'invalid_cnpj', message: 'Not a CNPJ.' }] })
    })
  })

  it('lists them by name', async () => {
    const { wrapper } = await mountView(IdentitiesView)
    expect(wrapper.findAll('tbody tr').map((r) => r.find('td').text())).toEqual(['Alfa', 'Zeta'])
  })

  it('edits one in a modal, with the address one line each and the banking details', async () => {
    const { wrapper } = await mountView(IdentitiesView)
    await wrapper.findAll('tbody tr')[0].find('button.edit').trigger('click')
    const modal = wrapper.find('.modal')
    expect(modal.find('textarea[name=address]').element.value).toBe('A\nB')
    expect(modal.find('input[name="banking.swift"]').element.value).toBe('X')
    await modal.find('input[name=name]').setValue('Alfa Ltda')
    await modal.find('form').trigger('submit')
    await flushPromises()
    expect(services.api.patch).toHaveBeenCalledWith('/identities/1', expect.objectContaining({ name: 'Alfa Ltda', address: ['A', 'B'] }))
    expect(wrapper.findAll('tbody tr').map((r) => r.find('td').text())).toEqual(['Alfa Ltda', 'Zeta'])
  })

  it('finds the identity\'s municipality by name, keeping its IBGE code', async () => {
    await loadTable('municipalities', 'en-US')
    const { wrapper } = await mountView(IdentitiesView)
    await wrapper.findAll('tbody tr')[0].find('button.edit').trigger('click')
    const input = wrapper.find('.modal input[role=combobox][name=municipality_code]')
    await input.setValue('belo horiz')
    await wrapper.find('.modal [role=option]').trigger('mousedown')
    await wrapper.find('.modal form').trigger('submit')
    await flushPromises()
    expect(services.api.patch).toHaveBeenCalledWith('/identities/1', expect.objectContaining({ municipality_code: '3106200' }))
  })

  it('asks a ME/EPP how it settles its taxes, and only a ME/EPP (Anexo I E0166)', async () => {
    const { wrapper } = await mountView(IdentitiesView)
    await wrapper.findAll('tbody tr')[0].find('button.edit').trigger('click')
    const modal = () => wrapper.find('.modal')
    expect(modal().find('select[name=simples_settlement]').exists()).toBe(false)
    await modal().find('select[name=simples_nacional]').setValue('3')
    expect(modal().find('select[name=simples_settlement]').findAll('option').map((o) => o.element.value)).toEqual(['', '1', '2', '3'])
    await modal().find('select[name=simples_settlement]').setValue('2')
    expect(modal().find('select[name=special_regime] option[value="9"]').text()).toBe('Others')
    await modal().find('form').trigger('submit')
    await flushPromises()
    expect(services.api.patch).toHaveBeenCalledWith('/identities/1', expect.objectContaining({ simples_nacional: '3', simples_settlement: '2' }))
  })

  it('creates one, showing the server\'s objections by field', async () => {
    const { wrapper } = await mountView(IdentitiesView)
    await wrapper.find('button.create-new').trigger('click')
    await wrapper.find('.modal form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.modal .field-error').text()).toBe('Not a CNPJ.')
  })

  it('reads the logo from an SVG file', async () => {
    const { wrapper } = await mountView(IdentitiesView)
    await wrapper.find('button.create-new').trigger('click')
    const input = wrapper.find('.modal input[name=logo_svg]')
    const file = new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' })
    Object.defineProperty(input.element, 'files', { value: [file] })
    await input.trigger('change')
    await new Promise((r) => setTimeout(r, 10))
    await wrapper.find('.modal form').trigger('submit')
    await flushPromises()
    expect(services.api.post).toHaveBeenCalledWith('/identities', expect.objectContaining({ logo_svg: '<svg/>' }))
  })
})

describe('payers', () => {
  beforeEach(() => {
    services.api = fakeApi({
      'GET /payers': { payers: [] },
      'POST /payers': (body) => ({ payer: { id: 4, ...body } })
    })
  })

  it('picks the country by name, in the page language, with Brazil first chosen', async () => {
    const { wrapper } = await mountView(PayersView)
    await wrapper.find('button.create-new').trigger('click')
    const select = wrapper.find('.modal select[name=country]')
    expect(select.element.value).toBe('BR')
    const options = select.findAll('option')
    expect(options.length).toBeGreaterThan(240)
    const label = (code) => options.find((o) => o.element.value === code).text()
    expect(label('BR')).toBe('Brazil')
    expect(label('US')).toBe('United States')
    const names = options.map((o) => o.text())
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en-US')))
  })

  it('keeps a saved country code that is not on the list', async () => {
    services.api = fakeApi({ 'GET /payers': { payers: [{ id: 7, name: 'Old', country: 'ZZ', document_kind: 'none', language: 'en-US' }] } })
    const { wrapper } = await mountView(PayersView)
    await wrapper.find('tbody tr button.edit').trigger('click')
    const select = wrapper.find('.modal select[name=country]')
    expect(select.element.value).toBe('ZZ')
    expect(select.find('option[value=ZZ]').text()).toBe('ZZ')
  })

  it('asks a Brazilian payer for CNPJ or CPF and the IBGE code, a foreign one for NIF and city', async () => {
    const { wrapper } = await mountView(PayersView)
    await wrapper.find('button.create-new').trigger('click')
    const modal = () => wrapper.find('.modal')
    await modal().find('select[name=country]').setValue('BR')
    expect(modal().findAll('select[name=document_kind] option').map((o) => o.element.value)).toEqual(['cnpj', 'cpf'])
    expect(modal().find('input[role=combobox][name=municipality_code]').exists()).toBe(true)
    expect(modal().find('input[name=city]').exists()).toBe(false)
    await modal().find('select[name=country]').setValue('US')
    expect(modal().findAll('select[name=document_kind] option').map((o) => o.element.value)).toEqual(['nif', 'none'])
    await modal().find('select[name=document_kind]').setValue('none')
    expect(modal().find('select[name=no_nif_reason]').exists()).toBe(true)
    expect(modal().find('input[name=city]').exists()).toBe(true)
    await modal().find('input[name=name]').setValue('Example Corp')
    await modal().find('form').trigger('submit')
    await flushPromises()
    expect(services.api.post).toHaveBeenCalledWith('/payers', expect.objectContaining({ name: 'Example Corp', country: 'US', document_kind: 'none' }))
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
  })
})
