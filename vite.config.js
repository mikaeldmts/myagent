import { defineConfig } from 'vite'

// The commit of this build, so the page can show if it is old.
const build = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || 'local'

export default defineConfig({
  define: {
    __BUILD__: JSON.stringify(build),
  },
  server: {
    host: true,
    allowedHosts: true,
  },
})
