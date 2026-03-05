import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    lib: {
      entry: 'src/index.js',
      formats: ['es'],
      fileName: 'index'
    },
    rollupOptions: {
      external: [
        'express',
        'cors',
        'dotenv',
        '@ai-sdk/groq',
        'ai',
        'zod',
        'node-fetch',
        '@qdrant/js-client-rest'
      ]
    },
    target: 'node18',
    outDir: 'dist',
    emptyOutDir: true
  }
})
