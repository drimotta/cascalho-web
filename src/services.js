// SPDX-License-Identifier: AGPL-3.0-only
// The two things the screens talk to: cascalho-server and the agent on
// this computer. Tests replace this module.
import { api } from './lib/api.js'
import { createAgent } from './lib/agent.js'

export { api }
export const agent = createAgent()
