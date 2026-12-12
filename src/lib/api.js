// SPDX-License-Identifier: AGPL-3.0-only
// The cascalho-server API: JSON under /api with the session cookie. Errors
// come back as ApiError, with the server's code, message and field problems.

export class ApiError extends Error {
  constructor(status, code, message, fields = {}, details = {}) {
    super(message)
    this.status = status
    this.code = code
    this.fields = fields
    this.details = details
  }

  // The first message for a field, or null.
  field(name) {
    return this.fields[name]?.[0]?.message ?? null
  }
}

function url(path, query) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== null && value !== undefined && value !== '') params.set(key, value)
  }
  const qs = params.toString()
  return `/api${path}${qs ? `?${qs}` : ''}`
}

let defaultLocale = 'pt-BR'
export function setApiLocale(locale) {
  defaultLocale = locale
}

async function request(method, path, body, { query, locale } = {}) {
  const headers = { Accept: 'application/json', 'Accept-Language': locale ?? defaultLocale }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  let response
  try {
    response = await fetch(url(path, query), {
      method,
      headers,
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body)
    })
  } catch {
    throw new ApiError(0, 'unreachable', 'unreachable')
  }
  const text = await response.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    // Not the API answering: a proxy error page such as nginx's 502.
    throw new ApiError(response.status, 'unreachable', 'unreachable')
  }
  if (!response.ok) {
    const { code = 'error', message = response.statusText, fields = {}, ...details } = json?.error ?? {}
    throw new ApiError(response.status, code, message, fields, details)
  }
  return json
}

export const api = {
  get: (path, options) => request('GET', path, undefined, options),
  post: (path, body = {}, options) => request('POST', path, body, options),
  put: (path, body, options) => request('PUT', path, body, options),
  patch: (path, body, options) => request('PATCH', path, body, options),
  delete: (path, options) => request('DELETE', path, undefined, options)
}
