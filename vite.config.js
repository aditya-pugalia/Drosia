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
        lab: resolve(root, 'lab.html'),
        references: resolve(root, 'references.html'),
        ...Object.fromEntries(
          Array.from({ length: 6 }, (_, index) => {
            const quiz = `quiz-${index + 1}`
            return [quiz, resolve(root, `${quiz}.html`)]
          }),
        ),
      },
    },
  },
})
