// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { createAppI18n } from '../../src/i18n.js'
import DpsElement from '../../src/components/DpsElement.vue'

const leaf = (name, min = 1, max = 1) => ({ name, min, max, type: 'T', items: [] })

function render(node, values) {
  return mount(DpsElement, { props: { node, values }, global: { plugins: [createAppI18n('en-US')] } })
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
})
