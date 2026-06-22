import { fileURLToPath, URL } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import topLevelAwait from 'vite-plugin-top-level-await'
import { workflow } from 'workflow/vite'
import config from './package.json'

import postCssPxToRem from 'postcss-pxtorem'
// @ts-ignore
import eslint from 'vite-plugin-eslint'

// 静默 Dart Sass 的 legacy-js-api 弃用警告（控制台不再刷屏）
process.env.SASS_SILENCE_DEPRECATIONS = ['legacy-js-api', 'import'].join(',')

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_APP')
  const rawAppName = config.name || ''
  // 构建期跳过 ESLint（dev 仍跑），节省 10-30% 构建时间
  // 原因：vite-plugin-eslint 1.8.1 不支持 enabled 选项，改用 mode 判断
  const isDev = mode === 'development'
  const isProd = mode === 'production'
  // 生产构建默认以根路径输出，避免 Vercel 子路径托管时静态资源 404；
  // 开发/测试保持 /<appName>/ 前缀，方便本地同时跑多 app。
  const publicBase = env.VITE_APP_PUBLIC_BASE
    || (mode === 'production' ? '/' : (rawAppName ? `/${rawAppName.replace(/^@/, '').replace(/\//g, '-')}/` : '/'))
  console.log('===========================================')
  console.log('项目名称', rawAppName)
  console.log('NODE_ENV：', process.env.NODE_ENV)
  console.log('构建目标', mode)
  console.log('环境变量', env)
  console.log('===========================================')
  // const isUseOSS = isProd && !(env.VITE_APP_SKIP_OSS === 'true')
  const isTest = mode === 'test'
  // 确保测试/部署构建的静态资源路径带上项目名前缀
  return {
    // 统一使用以斜杠包裹的前缀：`/admin/`；未设置则为 `/`
    base: publicBase,
    define: {
      'import.meta.env.VITE_APP_NAME': `"${rawAppName || ''}"`,
      'import.meta.env.VITE_APP_PUBLIC_BASE': `"${publicBase}"`
    },
    plugins: [
      tailwindcss(),
      workflow(),
      vue({
        template: {
          compilerOptions: {
            isCustomElement: (tag) => ['iconpark-icon'].includes(tag)
          }
        }
      }),
      vueJsx({
        isCustomElement: (tag) => ['iconpark-icon'].includes(tag),
        mergeProps: false
      }),
      // 仅 dev 模式启用 ESLint（构建期跳过，节省构建时间）
      ...(isDev ? [eslint({
        include: ['src/**/*.{ts,tsx,vue,js,jsx}'],
        exclude: ['node_modules', 'dist', '../../packages/**'],
        // 不因 ESLint 问题阻断开发，也不触发覆盖层
        failOnError: false,
        failOnWarning: false
      })] : []),
      topLevelAwait({
        promiseExportName: '__tla',
        promiseImportName: (i) => `__tla_${i}`
      }),
      // 内联插件：构建期生成 robots.txt（按 mode 区分策略）
      // 背景：内网 npm 私服对 vite-plugin-robots 403 拦截
      // 文档：.docs/06-22/admin后台robots协议生成需求.md
      {
        name: 'admin-generate-robots',
        apply: 'build',
        generateBundle(_config, bundle) {
          const content = isProd
            // 生产环境：全站禁止爬虫
            ? `# admin 后台 - 禁止所有爬虫索引
# 部署后访问：https://<admin-domain>/robots.txt
# 文档：.docs/06-22/admin后台robots协议生成需求.md
# 注意：本文件仅为爬虫协议层提示，非访问控制；真正的鉴权由后端 JWT 中间件保障。

User-agent: *
Disallow: /
`
            // dev / test 环境：允许爬虫（便于本地调试与抓包）
            : `# admin 后台 - ${mode} 环境允许爬虫（便于本地调试与抓包）
# 生产环境构建会覆盖为 Disallow: /

User-agent: *
Allow: /
`
          bundle['robots.txt'] = {
            type: 'asset',
            fileName: 'robots.txt',
            source: content,
            needsCodeReference: false,
            name: undefined,
            names: [],
            originalFileName: null,
            originalFileNames: []
          } as any
        }
      },
      // 内联插件：构建期生成 sitemap.xml（扫描 src/views/）
      // 与 auto.ts 第 10-14 行的 import.meta.glob 模式保持一致：
      //   - 排除 components/ 子目录
      //   - 排除 resume/ 目录
      //   - 仅识别 index.tsx / index.vue
      // 文档：.docs/06-22/admin后台robots协议生成需求.md（v1.3 扩展）
      {
        name: 'admin-generate-sitemap',
        apply: 'build',
        generateBundle(_config, bundle) {
          // 仅生产环境生成（与 robots.txt 一致；test/dev 不需要 sitemap）
          if (!isProd) return

          const viewsDir = path.resolve(__dirname, 'src/views')
          const urls = new Set<string>()

          // 递归扫描 views 目录（与 auto.ts glob 行为等效）
          const scan = (dir: string, baseRoute: string) => {
            if (!fs.existsSync(dir)) return
            const entries = fs.readdirSync(dir, { withFileTypes: true })
            for (const entry of entries) {
              // 与 auto.ts:11-13 排除规则一致
              if (entry.name === 'components') continue
              if (entry.name === 'resume') continue

              const full = path.join(dir, entry.name)
              if (entry.isDirectory()) {
                scan(full, `${baseRoute}/${entry.name}`)
              } else if (/^index\.(tsx|vue)$/i.test(entry.name)) {
                // 与 auto.ts:25-30 pathFromKey 逻辑一致
                urls.add(baseRoute || '/')
              }
            }
          }
          scan(viewsDir, '')

          // 兜底：根路径（/）必须包含
          urls.add('/')

          // baseUrl：优先读环境变量，否则用占位域名（部署前需替换）
          const baseUrl = process.env.VITE_APP_PUBLIC_BASE_URL
            || 'https://admin.your-domain.com'

          // 生成 sitemap.xml
          const sortedUrls = Array.from(urls).sort()
          const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sortedUrls.map(u => `  <url>
    <loc>${baseUrl}${u}</loc>
    <changefreq>daily</changefreq>
    <priority>0.5</priority>
  </url>`).join('\n')}
</urlset>
`

          bundle['sitemap.xml'] = {
            type: 'asset',
            fileName: 'sitemap.xml',
            source: xml,
            needsCodeReference: false,
            name: undefined,
            names: [],
            originalFileName: null,
            originalFileNames: []
          } as any

          // 构建期日志（方便排查）
          console.log(`[sitemap] generated ${sortedUrls.length} URLs`)
        }
      },
      // @ts-ignore
      // isUseOSS ? vitePluginAliOss(ossOptions) : undefined
    ],
    build: {
      outDir: process.env.VERCEL ? '../../dist/admin' : 'dist',
      emptyOutDir: true,
      minify: isTest ? false : true,
      sourcemap: isTest,
      rollupOptions: {
        output: {
          manualChunks(id) {
            // 将 Vue 生态拆分独立 chunk，避免与其它依赖合并后出现初始化顺序问题
            if (id.includes('/node_modules/vue/')) return 'vue'
            if (id.includes('/node_modules/@vue/')) return 'vue'
            if (id.includes('/node_modules/vue-router/')) return 'vue'
            if (id.includes('/node_modules/pinia/')) return 'vue'

            // Ant Design Vue 及其图标独立拆分
            if (id.includes('/node_modules/@ant-design/icons-svg/')) return 'antd-icons'
            if (id.includes('/node_modules/ant-design-vue/')) return 'antd'

            // 数据可视化库（合并以避免单 chunk 过小，提升缓存命中率）
            if (
              id.includes('/node_modules/echarts/')
            ) return 'data-viz'

            // 编辑器类
            if (
              id.includes('/node_modules/tinymce/') ||
              id.includes('/node_modules/@tinymce/')
            ) return 'tinymce'
            if (id.includes('/node_modules/md-editor-v3/')) return 'editor'

            // 表格
            if (id.includes('/node_modules/@surely-vue/table/')) return 'table'

            // 工具类
            if (
              id.includes('/node_modules/xlsx/') ||
              id.includes('/node_modules/qrcode') ||
              id.includes('/node_modules/cropperjs/') ||
              id.includes('/node_modules/lodash-es/')
            ) return 'utils'

            // 其它第三方库归入 vendor
            if (id.includes('/node_modules/')) return 'vendor'
          }
        }
      }
    },
    optimizeDeps: {
      include: [
        'simplebar-vue'
      ]
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },
    css: {
      preprocessorOptions: {
        scss: {
          // CI 环境下 sass-embedded 存在崩溃风险，切回 legacy API 更稳
          api: 'legacy',
          // 同步在 Vite 级别静默提示
          silenceDeprecations: ['import', 'legacy-js-api'],
          // 全局注入样式变量，所有 SCSS 均可使用 $prefix 等变量
          additionalData: '@use \'@pkg/styles/src/variables/index.scss\' as *;'
        }
      },
      postcss: {
        plugins: [
          postCssPxToRem({
            // 自适应，px>rem转换
            rootValue: 1, // 75表示750设计稿，37.5表示375设计稿
            // 优化：使用白名单替代 '*'，减少 PostCSS 遍历属性数量（构建提速 5-15%）
            propList: [
              'font', 'font-size', 'font-weight',
              'line-height', 'letter-spacing',
              'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
              'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
              'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
              'top', 'right', 'bottom', 'left',
              'border-radius', 'border-width', 'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
              'gap', 'row-gap', 'column-gap'
            ],
            selectorBlackList: ['.van'], // 过滤掉van-开头的class，不进行rem转换
            exclude: (file) => {
              return !/canvas-components/i.test(file)
            }
          })
        ]
      }
    },
    server: {
      port: 3300,
      allowedHosts: ['.ngrok-free.dev', 'declaratory-triatomically-anika.ngrok-free.dev'],
      hmr: { overlay: false },
      fs: {
        // 允许访问工作区 packages 源码（供 workspace 包直接以源码参与开发）
        allow: [
          fileURLToPath(new URL('../..', import.meta.url)),
          fileURLToPath(new URL('../../packages', import.meta.url))
        ]
      },
      proxy: {
        '/api': {
          target: env.VITE_APP_PROXY_TARGET,
          // target: 'http://localhost:3279',
          changeOrigin: true,
          // 覆写,替换掉/api
          // rewrite: (path) => {
          //   // return path
          //   return path.replace(/^\/api/, '')
          // }
        },
        // 让静态资源 /upload/* 在开发环境同源访问，避免绝对 3279 链接
        '/upload': {
          // target: 'http://localhost:3279',
          target: env.VITE_APP_PROXY_TARGET,
          changeOrigin: true
        },
        '/fakeApi': {
          // target: 'http://localhost:3279',
          target: env.VITE_APP_PROXY_TARGET,
          changeOrigin: true,
          // 覆写,替换掉/api
          rewrite: (path) => {
            return path
            // return path.replace(/^\/api/, '')
          }
        },
      }
    }
  }
})
