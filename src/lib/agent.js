// SPDX-License-Identifier: AGPL-3.0-only
// nfse-agent on this computer: it signs with the card and talks to the
// RFB. The page pairs with it once and keeps the token.

export const AGENT_URL = 'http://127.0.0.1:1917'
const TOKEN_KEY = 'nfse-agent-token'

export class AgentError extends Error {
  constructor(code, message, body = {}) {
    super(message)
    this.code = code
    this.body = body
    this.dpsId = body.dps_id ?? null
    this.signedXml = body.signed_xml ?? null
    this.messages = body.messages ?? []
  }
}

export function createAgent({ base = AGENT_URL, fetch = globalThis.fetch.bind(globalThis), storage = globalThis.localStorage } = {}) {
  const token = () => storage.getItem(TOKEN_KEY)

  async function call(method, path, body, auth) {
    const headers = { 'Content-Type': 'application/json' }
    if (auth && token()) headers.Authorization = `Bearer ${token()}`
    let response
    try {
      response = await fetch(`${base}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
      })
    } catch {
      throw new AgentError('agent_not_running', 'agent not running')
    }
    const text = await response.text()
    const json = text ? JSON.parse(text) : {}
    if (!response.ok) throw new AgentError(json.error?.code ?? 'error', json.error?.message ?? '', json)
    return json
  }

  async function status() {
    try {
      return { running: true, ...(await call('GET', '/v1/status', undefined, true)) }
    } catch (e) {
      if (e.code === 'agent_not_running') return { running: false }
      throw e
    }
  }

  async function pair() {
    const { token: t } = await call('POST', '/v1/pair', {})
    storage.setItem(TOKEN_KEY, t)
  }

  // Calls a paired endpoint, pairing first when needed (once).
  async function paired(method, path, body) {
    const s = await status()
    if (!s.running) throw new AgentError('agent_not_running', 'agent not running')
    if (!s.paired || !token()) await pair()
    try {
      return await call(method, path, body, true)
    } catch (e) {
      if (e.code !== 'unpaired') throw e
      storage.removeItem(TOKEN_KEY)
      await pair()
      return call(method, path, body, true)
    }
  }

  return {
    status,
    pair,
    certificates: () => paired('GET', '/v1/certificates').then((b) => b.certificates),
    issue: (environment, unsignedXml) => paired('POST', '/v1/issue', { environment, unsigned_xml: unsignedXml }),
    settle: (dpsId) => paired('POST', '/v1/settle', { dps_id: dpsId }),
    journal: () => paired('GET', '/v1/journal').then((b) => b.entries),
    forget: (dpsId) => paired('DELETE', `/v1/journal/${encodeURIComponent(dpsId)}`),
    // {environment, municipality, c_trib_nac, c_trib_mun, date, cnpj}
    municipalRate: (query) => paired('POST', '/v1/municipal_rate', query),
    // {environment, municipality, c_trib_nac, date, cnpj}
    municipalCodes: (query) => paired('POST', '/v1/municipal_codes', query),
    // {environment, chave_acesso, cnpj}: the DANFSe's base64 PDF, fetched
    // again when issue or settle could not
    danfse: (query) => paired('POST', '/v1/danfse', query).then((b) => b.pdf_b64)
  }
}
