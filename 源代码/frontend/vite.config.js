// Adapted from DCloud's vite preset. Proxy API calls for local H5 development.
import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'

export default defineConfig({
  plugins: [uni()],
  server: { host: '127.0.0.1', proxy: { '/api': process.env.SHIGUANG_DEV_API || 'http://127.0.0.1:8080' } },
})
