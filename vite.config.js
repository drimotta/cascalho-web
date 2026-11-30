// SPDX-License-Identifier: AGPL-3.0-only
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// In development the API is cascalho-server's bin/dev on port 2300.
export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: { '/api': process.env.CASCALHO_API ?? 'http://localhost:2300' }
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.js']
  }
})
