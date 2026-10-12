/**
 * Vitest 独立配置（照 frontApps/apps/admin/vitest.config.ts 模式，2026-10-12）
 *
 * 散落测试已按 AGENTS §10.1 迁入 monorepo 根 .test/frontApps/file-manager/unit/，
 * vitest 默认 include 不覆盖 root 外目录——此配置放开 fs.allow 并显式 include。
 */
import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    vue()
  ],
  css: {
    postcss: {
      plugins: []
    }
  },
  server: {
    fs: {
      allow: [
        fileURLToPath(new URL('../..', import.meta.url)),
        fileURLToPath(new URL('../../../.test', import.meta.url))
      ]
    }
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@pkg': fileURLToPath(new URL('../../packages', import.meta.url))
    }
  },
  test: {
    environment: 'jsdom',
    globals: false,
    include: [
      'src/**/*.{test,spec}.{ts,tsx,js,jsx}',
      '../../../.test/frontApps/file-manager/**/*.{test,spec}.{ts,tsx,js,jsx}'
    ],
    exclude: ['**/node_modules/**', '**/dist/**'],
    isolate: true,
    fileParallelism: false
  }
})
