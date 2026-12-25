import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages project site: https://<user>.github.io/bollywood-jeopardy/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: '/bollywood-jeopardy/',
})
