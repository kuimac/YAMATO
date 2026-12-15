import { defineConfig } from 'vite'

export default defineConfig({
  base: '/YAMATO/',
  build: {
    rollupOptions: {
      input: {
        main: new URL('index.html', import.meta.url).pathname,
        people: new URL('people.html', import.meta.url).pathname,
        person: new URL('person.html', import.meta.url).pathname,
      },
    },
  },
})
