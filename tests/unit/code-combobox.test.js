// SPDX-License-Identifier: AGPL-3.0-only
// A code field searched by name: an ARIA combobox over an official table.
import { describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createAppI18n } from '../../src/i18n.js'
import CodeCombobox from '../../src/components/CodeCombobox.vue'
import { loadTable } from '../../src/lib/code-tables.js'

async function render(props = {}, locale = 'en-US') {
  await loadTable(props.table ?? 'municipalities', locale)
  const wrapper = mount(CodeCombobox, {
    props: { table: 'municipalities', modelValue: '', id: 'city', name: 'city', ...props },
    attachTo: document.body,
    global: { plugins: [createAppI18n(locale)] }
  })
  await flushPromises()
  return wrapper
}

const picked = (wrapper) => wrapper.emitted('update:modelValue')?.map((e) => e[0]) ?? []
const options = (wrapper) => wrapper.findAll('[role=option]').map((o) => o.text())

describe('a code combobox', () => {
  it('is a combobox over a listbox, closed until something is typed', async () => {
    const wrapper = await render()
    const input = wrapper.find('input')
    expect(input.attributes()).toMatchObject({ role: 'combobox', 'aria-expanded': 'false', 'aria-autocomplete': 'list', id: 'city', name: 'city' })
    expect(wrapper.find('[role=listbox]').exists()).toBe(false)
    await input.setValue('belo hori')
    expect(input.attributes('aria-expanded')).toBe('true')
    const listbox = wrapper.find('[role=listbox]')
    expect(input.attributes('aria-controls')).toBe(listbox.attributes('id'))
    expect(options(wrapper)).toContain('Belo Horizonte (MG) — 3106200')
    wrapper.unmount()
  })

  it('shows the saved code by name', async () => {
    const wrapper = await render({ modelValue: '3106200' })
    expect(wrapper.find('input').element.value).toBe('Belo Horizonte (MG) — 3106200')
    wrapper.unmount()
  })

  it('keeps a saved code that is not on the list', async () => {
    const wrapper = await render({ modelValue: '9999999' })
    const input = wrapper.find('input')
    expect(input.element.value).toBe('9999999')
    await input.trigger('focus')
    await input.trigger('blur')
    expect(input.element.value).toBe('9999999')
    expect(picked(wrapper)).toEqual([])
    wrapper.unmount()
  })

  it('asks for three letters before suggesting names, and says when nothing matches', async () => {
    const wrapper = await render()
    const input = wrapper.find('input')
    await input.setValue('Be')
    expect(options(wrapper)).toEqual([])
    expect(wrapper.find('.combobox-status').text()).toBe('Type at least 3 letters of the name, or the code')
    await input.setValue('Xyzzy')
    expect(wrapper.find('.combobox-status').text()).toBe('Nothing matches')
    wrapper.unmount()
  })

  it('suggests codes from the first digit', async () => {
    const wrapper = await render()
    await wrapper.find('input').setValue('310620')
    expect(options(wrapper)).toEqual(['Belo Horizonte (MG) — 3106200'])
    wrapper.unmount()
  })

  it('picks with the arrow keys and Enter, storing only the code', async () => {
    const wrapper = await render()
    const input = wrapper.find('input')
    await input.setValue('belo hori')
    await input.trigger('keydown', { key: 'ArrowDown' })
    const first = wrapper.findAll('[role=option]')[0]
    expect(first.attributes('aria-selected')).toBe('true')
    expect(input.attributes('aria-activedescendant')).toBe(first.attributes('id'))
    await input.trigger('keydown', { key: 'Enter' })
    expect(picked(wrapper)).toEqual(['3106200'])
    expect(input.attributes('aria-expanded')).toBe('false')
    expect(input.element.value).toBe('Belo Horizonte (MG) — 3106200')
    wrapper.unmount()
  })

  it('moves up and down the list without running off it', async () => {
    const wrapper = await render()
    const input = wrapper.find('input')
    await input.setValue('31062')
    await input.trigger('keydown', { key: 'ArrowDown' })
    await input.trigger('keydown', { key: 'ArrowDown' })
    await input.trigger('keydown', { key: 'ArrowUp' })
    await input.trigger('keydown', { key: 'Enter' })
    expect(picked(wrapper)).toEqual(['3106200'])
    wrapper.unmount()
  })

  it('picks with the mouse', async () => {
    const wrapper = await render()
    await wrapper.find('input').setValue('belo hori')
    await wrapper.findAll('[role=option]')[0].trigger('mousedown')
    expect(picked(wrapper)).toEqual(['3106200'])
    wrapper.unmount()
  })

  it('closes on Escape and goes back to what was saved', async () => {
    const wrapper = await render({ modelValue: '3106200' })
    const input = wrapper.find('input')
    await input.setValue('recif')
    await input.trigger('keydown', { key: 'Escape' })
    expect(input.attributes('aria-expanded')).toBe('false')
    expect(input.element.value).toBe('Belo Horizonte (MG) — 3106200')
    expect(picked(wrapper)).toEqual([])
    wrapper.unmount()
  })

  it('on leaving, takes a code typed in full, keeps the saved one for anything else, and clears when emptied', async () => {
    const wrapper = await render({ modelValue: '3106200' })
    const input = wrapper.find('input')
    await input.setValue('recif')
    await input.trigger('blur')
    expect(input.element.value).toBe('Belo Horizonte (MG) — 3106200')
    await input.setValue('2611606')
    await input.trigger('blur')
    await input.setValue('')
    await input.trigger('blur')
    expect(picked(wrapper)).toEqual(['2611606', ''])
    wrapper.unmount()
  })

  it('names countries in the page language and finds them by code', async () => {
    const wrapper = await render({ table: 'countries' }, 'pt-BR')
    await wrapper.find('input').setValue('us')
    expect(options(wrapper)).toEqual(['Estados Unidos — US'])
    await wrapper.find('input').setValue('a')
    expect(wrapper.find('.combobox-status').text()).toBe('Digite ao menos 3 letras do nome, ou o código')
    wrapper.unmount()
  })
})
