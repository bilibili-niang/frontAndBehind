import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import electron from 'vite-plugin-electron/simple'

// CodeScope：renderer（Vue3）+ 主进程/preload（vite-plugin-electron 一条链，ADR-006/技术调查 §3.1）
// resolve.dedupe：宿主 monorepo 防 vue 多实例（历史坑，见宿主 memory）
export default defineConfig({
  resolve: {
    dedupe: ['vue', 'vue-router', 'pinia'],
  },
  plugins: [
    vue(),
    vueJsx(),
    electron({
      main: {
        entry: 'electron/main/index.ts',
        vite: {
          build: {
            outDir: 'dist-electron',
            rollupOptions: {
              output: {
                // 主进程保持单文件入口（package.json main 指向它）
                entryFileNames: 'main/index.js',
              },
            },
          },
        },
      },
      preload: {
        // sandbox:true 下 preload 仅支持 CJS（技术调查 §3.1）
        input: 'electron/preload/index.ts',
        vite: {
          build: {
            outDir: 'dist-electron',
            rollupOptions: {
              output: {
                entryFileNames: 'preload/index.cjs',
              },
            },
          },
        },
      },
    }),
  ],
  server: {
    port: 5175,
    strictPort: true,
  },
  css: {
    preprocessorOptions: {
      scss: {
        // CI 下 sass-embedded 崩溃风险 → legacy API（admin 同款配置）
        api: 'legacy',
        silenceDeprecations: ['import', 'legacy-js-api'],
        // 全局注入样式变量（$prefix 等），@pkg/styles 与本 app scss 均可使用
        additionalData: `@use '@pkg/styles/src/variables/index.scss' as *;`,
      },
    },
  },
  build: {
    outDir: 'dist',
    base: './',
  },
})
