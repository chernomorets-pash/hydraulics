import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { defineConfig } from 'vitest/config'

// `--mode claude` packs everything into one HTML file, which is how the page
// is published inside Claude. The normal build is for ordinary web hosting.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'claude' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'claude' ? 'dist-claude' : 'dist' },
  test: { environment: 'jsdom', setupFiles: './src/test-setup.ts' },
}))
