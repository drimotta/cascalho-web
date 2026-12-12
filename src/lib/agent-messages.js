// SPDX-License-Identifier: AGPL-3.0-only

// The agent's error codes the page words itself, under statement.errors.
const KNOWN = ['agent_not_running', 'pin', 'pin_locked', 'certificate_mismatch', 'token', 'cancelled', 'network']

/**
 * What to tell the user when a step that goes through the agent fails.
 *
 * @param {Function} t vue-i18n's translate
 * @param {Error} e an ApiError (it has a status, and the server already
 *   translated its message) or an AgentError
 * @returns {string} the message to show
 */
export function failureMessage(t, e) {
  if (e.status !== undefined) return e.message
  if (KNOWN.includes(e.code)) return t(`statement.errors.${e.code}`)
  return t('statement.errors.other', { message: e.message || e.code })
}
