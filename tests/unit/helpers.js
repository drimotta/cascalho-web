// SPDX-License-Identifier: AGPL-3.0-only
// Mounting a view with the app's i18n (in en-US), a fresh store, and a
// router in memory. The API is a table of fake responses by method and path.
import { vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createAppI18n } from '../../src/i18n.js'
import { routes } from '../../src/router.js'
import { ApiError } from '../../src/lib/api.js'

// routes: {'GET /identities': body | (body, options) => body | ApiError}
export function fakeApi(routes = {}) {
  const handler = (method) => vi.fn(async (path, body, options) => {
    const q = method === 'GET' || method === 'DELETE' ? body?.query : options?.query
    const key = `${method} ${path}`
    const found = key in routes ? routes[key] : undefined
    if (found === undefined) throw new ApiError(404, 'not_found', `no fake for ${key}`)
    const value = typeof found === 'function' ? await found(method === 'GET' ? q : body, q) : found
    if (value instanceof ApiError) throw value
    return structuredClone(value)
  })
  return { get: handler('GET'), post: handler('POST'), put: handler('PUT'), patch: handler('PATCH'), delete: handler('DELETE') }
}

export async function mountView(component, { path = '/', props = {} } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({ history: createMemoryHistory(), routes })
  router.push(path)
  await router.isReady()
  const wrapper = mount(component, {
    props,
    attachTo: document.body,
    global: { plugins: [createAppI18n('en-US'), pinia, router] }
  })
  await flushPromises()
  return { wrapper, router }
}

export { flushPromises }

export const identity = (id, name) => ({ id, name, document: '12345678000195' })
export const payer = (id, name) => ({ id, name, country: 'US', language: 'en-US' })
