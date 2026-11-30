// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { fakeApi, flushPromises, identity, mountView } from './helpers.js'

const services = vi.hoisted(() => ({ api: null, agent: {} }))
vi.mock('../../src/services.js', () => services)

import EntityPicker from '../../src/components/EntityPicker.vue'
import { useDirectory } from '../../src/stores/directory.js'

const host = (selected) => defineComponent({
  setup: () => () => h(EntityPicker, { kind: 'identity', modelValue: selected.value, 'onUpdate:modelValue': (v) => { selected.value = v } })
})

async function picker(identities) {
  services.api = fakeApi({
    'GET /identities': { identities },
    'POST /identities': (body) => ({ identity: { id: 9, ...body } })
  })
  const selected = ref(null)
  const mounted = await mountView(host(selected))
  await useDirectory().loadIdentities()
  await flushPromises()
  return { ...mounted, selected }
}

describe('choosing an identity or a payer', () => {
  it('takes the only one there is, without a dropdown', async () => {
    const { wrapper, selected } = await picker([identity(1, 'Drimotta')])
    expect(selected.value).toBe(1)
    expect(wrapper.find('select').exists()).toBe(false)
    expect(wrapper.text()).toContain('Drimotta')
  })

  it('offers a dropdown when there are several, in name order', async () => {
    const { wrapper, selected } = await picker([identity(2, 'Zeta'), identity(1, 'Alfa')])
    expect(selected.value).toBe(null)
    expect(wrapper.findAll('option').map((o) => o.text())).toEqual(['Choose…', 'Alfa', 'Zeta'])
    await wrapper.find('select').setValue('2')
    expect(selected.value).toBe(2)
  })

  it('creates a new one in a modal and picks it', async () => {
    const { wrapper, selected } = await picker([])
    await wrapper.find('button.create-new').trigger('click')
    const modal = wrapper.find('.modal')
    expect(modal.exists()).toBe(true)
    await modal.find('input[name=name]').setValue('Nova')
    await modal.find('form').trigger('submit')
    await flushPromises()
    expect(services.api.post).toHaveBeenCalledWith('/identities', expect.objectContaining({ name: 'Nova' }))
    expect(selected.value).toBe(9)
    expect(wrapper.find('.modal').exists()).toBe(false)
  })
})
