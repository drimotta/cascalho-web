// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { createAppI18n } from '../../src/i18n.js'
import DpsElement from '../../src/components/DpsElement.vue'

const leaf = (name, min = 1, max = 1) => ({ name, min, max, type: 'T', items: [] })

function render(node, values, locale = 'en-US') {
  return mount(DpsElement, { props: { node, values }, global: { plugins: [createAppI18n(locale)] } })
}

describe('a DPS element', () => {
  it('repeats a group, each with its own fields', async () => {
    const node = { name: 'gCobranca', min: 1, max: 20, type: 'T', items: [leaf('vCobranca')] }
    const values = reactive({ gCobranca: [{ vCobranca: '' }] })
    const wrapper = render(node, values)
    await wrapper.find('input[name="gCobranca[0]/vCobranca"]').setValue('10')
    await wrapper.find('button.add-another').trigger('click')
    await wrapper.find('input[name="gCobranca[1]/vCobranca"]').setValue('20')
    expect(values.gCobranca).toEqual([{ vCobranca: '10' }, { vCobranca: '20' }])
    await wrapper.findAll('button.remove')[0].trigger('click')
    expect(values.gCobranca).toEqual([{ vCobranca: '20' }])
    expect(wrapper.find('button.remove').exists()).toBe(false)
  })

  it('repeats a field', async () => {
    const values = reactive({ xItemPed: [''] })
    const wrapper = render(leaf('xItemPed', 1, 99), values)
    await wrapper.find('button.add-another').trigger('click')
    await wrapper.find('input[name="xItemPed[1]"]').setValue('B')
    expect(values.xItemPed).toEqual(['', 'B'])
  })

  it('labels a field in the page language, with the official description as help', () => {
    const node = { ...leaf('cLocPrestacao'), doc: 'Código do município onde o serviço foi prestado (tabela do IBGE)' }
    const english = render(node, reactive({ cLocPrestacao: '' }))
    expect(english.find('.field-label').text()).toBe('Municipality where provided (IBGE code)')
    expect(english.find('.field-hint').text()).toBe('Código do município onde o serviço foi prestado (tabela do IBGE)')
    const portuguese = render(node, reactive({ cLocPrestacao: '' }), 'pt-BR')
    expect(portuguese.find('.field-label').text()).toBe('Município da prestação (código IBGE)')
  })

  it('labels groups, choices and optional parts', () => {
    const node = {
      name: 'serv', min: 1, max: 1, type: 'T', items: [
        { choice: [leaf('cLocPrestacao'), leaf('cPaisPrestacao')], optional: false },
        { name: 'comExt', min: 0, max: 1, type: 'T', items: [leaf('nDUE')] }
      ]
    }
    const wrapper = render(node, reactive({ serv: { cLocPrestacao: '' } }), 'es-LA')
    expect(wrapper.find('legend').text()).toBe('Servicio prestado')
    expect(wrapper.findAll('option').map((o) => o.text())).toEqual([
      'Municipio de la prestación (código IBGE)', 'País de la prestación (código ISO)'
    ])
    expect(wrapper.find('.dps-include').text()).toContain('Comercio exterior')
  })

  it('falls back to the element name when there is no label', () => {
    const wrapper = render(leaf('xNovoCampo'), reactive({ xNovoCampo: '' }))
    expect(wrapper.find('.field-label').text()).toBe('xNovoCampo')
    expect(wrapper.find('.field-hint').exists()).toBe(false)
  })
})

describe('a simpler DPS form', () => {
  const group = (name, items, min = 1) => ({ name, min, max: 1, type: 'T', items })

  it('shows a choice of fields as a picker beside one input, with no "one of" box', async () => {
    const node = { choice: [leaf('CNPJ'), leaf('CPF')], optional: false }
    const values = reactive({ CNPJ: '' })
    const wrapper = render(node, values, 'pt-BR')
    expect(wrapper.find('legend').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Um de')
    const row = wrapper.find('.dps-choice-row')
    expect(row.find('select[name="choice"]').exists()).toBe(true)
    await row.find('input[name="CNPJ"]').setValue('12345678000190')
    expect(values.CNPJ).toBe('12345678000190')
    expect(wrapper.findAll('.field-label')).toHaveLength(0)
  })

  it('shows the fields of a chosen group in place, without another box', async () => {
    const node = { choice: [group('endNac', [leaf('cMun')]), group('endExt', [leaf('xCidade')])], optional: false }
    const values = reactive({ endNac: { cMun: '' } })
    const wrapper = render(node, values)
    expect(wrapper.find('fieldset').exists()).toBe(false)
    await wrapper.find('select').setValue('endExt')
    await wrapper.find('input[name="endExt/xCidade"]').setValue('Lisboa')
    expect(values).toEqual({ endExt: { xCidade: 'Lisboa' } })
  })

  it('names an optional field once, on its checkbox', async () => {
    const values = reactive({})
    const wrapper = render(leaf('fone', 0), values, 'pt-BR')
    const include = wrapper.find('input[name="fone/include"]')
    expect(wrapper.find('.dps-include').text()).toBe('Telefone')
    await include.setValue(true)
    await wrapper.find('input[name="fone"]').setValue('5511999999999')
    expect(values.fone).toBe('5511999999999')
    expect(wrapper.text().match(/Telefone/g)).toHaveLength(1)
  })

  it('puts an optional group\'s checkbox in its title', async () => {
    const values = reactive({})
    const wrapper = render(group('dest', [leaf('xNome')], 0), values, 'pt-BR')
    expect(wrapper.find('legend input[name="dest/include"]').exists()).toBe(true)
    expect(wrapper.find('legend').text()).toBe('Destinatário')
    expect(wrapper.find('input[name="dest/xNome"]').exists()).toBe(false)
    await wrapper.find('input[name="dest/include"]').setValue(true)
    expect(wrapper.find('input[name="dest/xNome"]').exists()).toBe(true)
    expect(wrapper.text().match(/Destinatário/g)).toHaveLength(1)
  })
})
