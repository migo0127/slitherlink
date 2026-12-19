// Vite 設定檔（同時包含 Vitest 測試設定）
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  // 部署到 GitHub Pages 時，網址為 https://帳號.github.io/slitherlink/，
  // 所以 base 必須是 '/slitherlink/'；若 repo 名稱不同請一併修改。
  // 若 repo 是「帳號.github.io」，則改成 '/'。
  base: '/slitherlink/',
  worker: {
    // Web Worker 以 ES module 格式打包，才能在 worker 內使用 import
    format: 'es',
  },
  test: {
    // 核心邏輯是純 TypeScript，用 node 環境測試即可
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
})
