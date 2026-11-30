// SPDX-License-Identifier: AGPL-3.0-only
// The two things the screens talk to: cascalho-server and the agent on
// this computer. Tests replace this module; the end-to-end test builds
// with VITE_AGENT_URL pointing at an agent on another port.
import { api } from './lib/api.js'
import { AGENT_URL, createAgent } from './lib/agent.js'

export { api }
export const agent = createAgent({ base: import.meta.env.VITE_AGENT_URL || AGENT_URL })
