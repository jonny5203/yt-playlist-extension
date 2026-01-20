import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import { copyFileSync, mkdirSync } from 'fs'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), {
    name: 'copy-files',
    closeBundle: () => {
      // Copy manifest.json to dist folder
      copyFileSync('manifest.json', 'dist/manifest.json')
      // Copy background.js to dist folder
      copyFileSync('background.js', 'dist/background.js')
      // Copy content scripts
      mkdirSync('dist/content-scripts', { recursive: true })
      copyFileSync('content-scripts/fullscreen-listener.js', 'dist/content-scripts/fullscreen-listener.js')
    }
  }],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      input: {
        sidepanel: 'sidepanel.html',
      },
    },
  },
})
