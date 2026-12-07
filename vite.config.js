import { defineConfig } from 'vite'

// every page of the site, so `npm run build` outputs all of them
const pages = ['index', 'd', 'lessons', 'quiz-1', 'quiz-2', 'quiz-3', 'quiz-4', 'quiz-5', 'quiz-6']

export default defineConfig({
  build: {
    rollupOptions: {
      input: Object.fromEntries(pages.map((name) => [name, `${name}.html`])),
    },
  },
})
