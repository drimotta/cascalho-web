// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from '../../src/lib/api.js'

function respond(status, body, headers = { 'Content-Type': 'application/json' }) {
  return vi.fn().mockResolvedValue(new Response(body === undefined ? null : JSON.stringify(body), { status, headers }))
}

afterEach(() => vi.unstubAllGlobals())

describe('api', () => {
  it('sends JSON with the cookie and the language, and returns the body', async () => {
    const fetch = respond(201, { payer: { id: 1 } })
    vi.stubGlobal('fetch', fetch)
    const body = await api.post('/payers', { name: 'Example' }, { locale: 'en-US' })
    expect(body).toEqual({ payer: { id: 1 } })
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('/api/payers')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('same-origin')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(init.headers['Accept-Language']).toBe('en-US')
    expect(JSON.parse(init.body)).toEqual({ name: 'Example' })
  })

  it('puts JSON too', async () => {
    const fetch = respond(200, { fiscal_statement: { id: 7 } })
    vi.stubGlobal('fetch', fetch)
    await api.put('/fiscal_statements/7/danfse', { danfse_pdf_b64: 'UERG' })
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('/api/fiscal_statements/7/danfse')
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body)).toEqual({ danfse_pdf_b64: 'UERG' })
  })

  it('turns an error body into an ApiError with its fields', async () => {
    vi.stubGlobal('fetch', respond(422, {
      error: { code: 'invalid', message: 'Check the fields.', fields: { amount: [{ code: 'required', message: 'Required.' }] } }
    }))
    const error = await api.post('/fiscal_statements', {}).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(422)
    expect(error.code).toBe('invalid')
    expect(error.fields.amount[0].message).toBe('Required.')
    expect(error.field('amount')).toBe('Required.')
    expect(error.field('payer_id')).toBeNull()
  })

  it('keeps the details of a conflict', async () => {
    vi.stubGlobal('fetch', respond(409, { error: { code: 'outcome_pending', message: 'x', dps_id: 'DPS1', id: 4 } }))
    const error = await api.post('/fiscal_statements', {}).catch((e) => e)
    expect(error.details).toMatchObject({ dps_id: 'DPS1', id: 4 })
  })

  it('reports a server it cannot reach as unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const error = await api.get('/session').catch((e) => e)
    expect(error.code).toBe('unreachable')
  })

  it('reports a reply that is not JSON, like a proxy 502 page, as unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>502 Bad Gateway</html>', { status: 502, headers: { 'Content-Type': 'text/html' } })))
    const error = await api.post('/session', {}).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(502)
    expect(error.code).toBe('unreachable')
  })

  it('builds query strings without empty filters', async () => {
    const fetch = respond(200, { payments: [] })
    vi.stubGlobal('fetch', fetch)
    await api.get('/payments', { query: { month: '2026-11', status: '', payer_id: null } })
    expect(fetch.mock.calls[0][0]).toBe('/api/payments?month=2026-11')
  })
})
