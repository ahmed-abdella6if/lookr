import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // the PGlite database suites run real migrations in-process; give them room when run in parallel
  test: { testTimeout: 20000 },
})
