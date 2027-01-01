import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { siteHead } from './scripts/site-head'
import { textSize } from './scripts/text-size'
import hosting from './vercel.json'

export default defineConfig(({ mode }) => {
  // На своём компьютере сайт и сервер живут по одному адресу, а в интернете адрес сервера задаёт VITE_API_URL
  const env = loadEnv(mode, process.cwd())
  if (process.env.VERCEL && !env.VITE_API_URL) {
    throw new Error('Добавь в настройках Vercel переменную VITE_API_URL: без адреса сервера сайт откроется пустым')
  }
  const proxy = { '/api': process.env.API_PROXY ?? 'http://localhost:8000' }
  return {
    plugins: [react(), tailwindcss(), siteHead(env)],
    css: { postcss: { plugins: [textSize] } },
    server: { proxy },
    // npm run preview показывает собранный сайт с той же защитой, что и на хостинге
    preview: { proxy, headers: Object.fromEntries(hosting.headers[0].headers.map(({ key, value }) => [key, value])) },
  }
})
