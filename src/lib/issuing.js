// SPDX-License-Identifier: AGPL-3.0-only
// Carrying a DPS from the server to the agent and its outcome back. The
// agent never calls the server: the page records what the agent says, and
// the agent's journal keeps each signed DPS until the server has it.

const SETTLED = ['authorized', 'rejected']

// The outcome body the server takes, from what the agent returned.
function outcomeOf(result) {
  if (result.status === 'rejected') return { status: 'rejected', messages: result.messages ?? [], signed_xml: result.signed_xml }
  if (result.status === 'unknown') return { status: 'unknown', signed_xml: result.signed_xml }
  const body = { status: 'authorized', chave_acesso: result.chave_acesso, nfse_xml: result.nfse_xml }
  if (result.pdf_b64) body.danfse_pdf_b64 = result.pdf_b64
  if (result.signed_xml) body.signed_xml = result.signed_xml
  return body
}

// Runs the agent call and turns its outcome into a result; an error from
// before anything was signed is thrown as it is.
async function outcome(call) {
  try {
    return { status: 'authorized', ...(await call()) }
  } catch (e) {
    if (e.code === 'rejected') return { status: 'rejected', messages: e.messages, signed_xml: e.signedXml, dps_id: e.dpsId }
    if (e.dpsId) return { status: 'unknown', signed_xml: e.signedXml, dps_id: e.dpsId, error: e.code }
    throw e
  }
}

async function record({ api, agent, statement, result }) {
  const body = outcomeOf(result)
  let saved = null
  try {
    saved = (await api.post(`/fiscal_statements/${statement.id}/outcome`, body)).fiscal_statement
  } catch (e) {
    if (e.code !== 'already_settled') throw e
  }
  if (SETTLED.includes(body.status)) await agent.forget(statement.dps_id)
  return { outcome: body.status, messages: body.messages ?? [], statement: saved }
}

export async function issue({ api, agent, statement }) {
  const result = await outcome(() => agent.issue(statement.environment, statement.xml))
  return record({ api, agent, statement, result })
}

export async function settle({ api, agent, statement }) {
  const result = await outcome(() => agent.settle(statement.dps_id))
  return record({ api, agent, statement, result })
}

// After a closed tab or a crash: records what the agent's journal knows
// and the server does not. Returns the DPS ids it recorded.
export async function recover({ api, agent }) {
  const entries = await agent.journal()
  if (entries.length === 0) return []
  const { fiscal_statements: statements } = await api.get('/fiscal_statements')
  const byDps = new Map(statements.map((s) => [s.dps_id, s]))
  const recorded = []
  for (const entry of entries) {
    const statement = byDps.get(entry.dps_id)
    if (!statement) continue
    if (SETTLED.includes(statement.status)) {
      await agent.forget(entry.dps_id)
      continue
    }
    const result = entry.status === 'submitting' ? { ...entry, status: 'unknown' } : entry
    if (statement.status === 'unknown' && result.status === 'unknown') continue
    await record({ api, agent, statement, result })
    recorded.push(entry.dps_id)
  }
  return recorded
}

/**
 * Fetches an authorized statement's DANFSe through the agent and stores it
 * on the server, for when the agent could not fetch it with the NFS-e.
 *
 * @param {object} args
 * @param {object} args.api the server API
 * @param {object} args.agent the agent client
 * @param {object} args.statement an authorized statement: id, environment, chave_acesso
 * @param {string} [args.cnpj] the identity's CNPJ, to preselect its certificate
 * @returns {Promise<object>} the statement as the server now has it (danfse true)
 */
export async function fetchDanfse({ api, agent, statement, cnpj }) {
  const pdf = await agent.danfse({ environment: statement.environment, chave_acesso: statement.chave_acesso, cnpj })
  return (await api.put(`/fiscal_statements/${statement.id}/danfse`, { danfse_pdf_b64: pdf })).fiscal_statement
}
