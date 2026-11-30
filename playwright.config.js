// SPDX-License-Identifier: AGPL-3.0-only
import { defineConfig } from '@playwright/test'

// e2e/stack.py brings up the agent (SoftHSM), the server and the built
// app; see e2e/global-setup.js.
export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  workers: 1,
  globalSetup: './e2e/global-setup.js',
  use: { locale: 'en-US', trace: 'off', actionTimeout: 15_000 },
  expect: { timeout: 15_000 }
})
