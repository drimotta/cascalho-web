// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../src/lib/api.js'
import { fakeApi, flushPromises, mountView } from './helpers.js'

const services = vi.hoisted(() => ({ api: null, agent: {} }))
vi.mock('../../src/services.js', () => services)

import LoginView from '../../src/views/LoginView.vue'

describe('signing in', () => {
  beforeEach(() => {
    services.api = fakeApi({
      'POST /session': (body) => body.password === 'right'
        ? { user: { email: body.email } }
        : new ApiError(401, 'invalid_credentials', 'Wrong email or password.')
    })
  })

  it('signs in and goes to the payments', async () => {
    const { wrapper, router } = await mountView(LoginView, { path: '/login' })
    await wrapper.find('input[type=email]').setValue('a@example.com')
    await wrapper.find('input[type=password]').setValue('right')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(services.api.post).toHaveBeenCalledWith('/session', { email: 'a@example.com', password: 'right' })
    expect(router.currentRoute.value.name).toBe('payments')
  })

  it('shows the server\'s single answer for any bad sign-in', async () => {
    const { wrapper, router } = await mountView(LoginView, { path: '/login' })
    await wrapper.find('input[type=email]').setValue('a@example.com')
    await wrapper.find('input[type=password]').setValue('wrong')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toBe('Wrong email or password.')
    expect(router.currentRoute.value.name).toBe('login')
  })
})
