// SPDX-License-Identifier: AGPL-3.0-only
// Starts e2e/stack.py and waits for it to write where everything is.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export default async function globalSetup() {
  const state = join(mkdtempSync(join(tmpdir(), 'cascalho-e2e-state-')), 'stack.json')
  const stack = spawn('python3', [join(import.meta.dirname, 'stack.py'), state], { stdio: 'inherit' })
  let exited = null
  stack.on('exit', (code) => { exited = code })
  const deadline = Date.now() + 240_000
  while (!existsSync(state)) {
    if (exited !== null) throw new Error(`e2e/stack.py exited with ${exited}`)
    if (Date.now() > deadline) throw new Error('e2e/stack.py did not come up')
    await new Promise((r) => setTimeout(r, 250))
  }
  process.env.CASCALHO_E2E = readFileSync(state, 'utf8')
  return async () => {
    stack.kill('SIGTERM')
    await new Promise((r) => (exited !== null ? r() : stack.on('exit', r)))
  }
}
