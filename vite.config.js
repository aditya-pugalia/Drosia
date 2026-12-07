import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        home: resolve(root, 'index.html'),
        dashboard: resolve(root, 'd.html'),
        auth: resolve(root, 'auth.html'),
        lessons: resolve(root, 'lessons.html'),
        quiz1: resolve(root, 'quiz-1.html'),
        quiz2: resolve(root, 'quiz-2.html'),
        quiz3: resolve(root, 'quiz-3.html'),
        quiz4: resolve(root, 'quiz-4.html'),
        quiz5: resolve(root, 'quiz-5.html'),
        quiz6: resolve(root, 'quiz-6.html'),
      },
    },
  },
})
