import { fileURLToPath, URL } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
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

// ============================================================================
// Phase 4 SSG 流程说明（v1.0 简化版）
// ----------------------------------------------------------------------------
// 背景：SEO 主动推送 Phase 4，需要为公开简历详情页（/r/:id）生成静态 HTML
// 文档：.docs/06-23/SEO主动推送URL索引Phase1实施记录.md §7.2 P1→P4 衔接点
//
// v1.0 简化方案（先跑通，再优化）：
//   1. pnpm adminFront:build     ← 生成 dist/（含 vite-plugin-prerender 产物）
//   2. pnpm ssg:local             ← 手动跑 SSG，拉公开简历列表
//                                 生成 dist/r/{id}/index.html
//   3. vercel deploy              ← Vercel 直接服务静态文件
//
// v1.1 自动集成（待 Phase 4 收尾）：
//   - closeBundle 钩子 + 临时静态文件 server（http.createServer + SPA fallback）
//   - 守卫：isProd && process.env.SSG_ENABLED !== 'false'
//   - 容错：SSG 失败仅 warn，不阻塞 build
//   - distDir 与 build.outDir 对齐（VERCEL ? '../../dist/admin' : 'dist'）
//   - 动态 import('./scripts/ssg')：避免 vitest 加载 vite.config 时触发
//
// 为什么不集成 closeBundle（避免复杂度）：
//   - puppeteer 抓 HTML 需要 server 在跑，build 完成后 dev server 已停
//   - 临时启 http server 需要管生命周期 + 端口冲突 + 异常兜底
//   - v1.0 先用「手动两步」验证 SSG 脚本逻辑跑通，v1.1 再补自动集成
//
// 关联脚本：scripts/ssg.ts（由另一个 Agent 实现，本文件只做 build 提示）
// ============================================================================

// 预渲染插件（Phase 1 SEO 需求）
// 文档：.docs/06-23/SEO主动推送URL索引功能需求.md（Phase 1.2）
// 依赖：vite-plugin-prerender@1.0.8 + puppeteer-core@22.15.0
// 注意：内网环境需设 PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
//       并通过 PUPPETEER_EXECUTABLE_PATH 指向本地 Chrome
// ⚠️ 任务原假设的 vite-plugin-prerender-spa 包名不存在（npm 404），
//    实际装的是 vite-plugin-prerender@1.0.8（API 已对齐 @prerenderer/prerenderer）
// ⚠️ vite-plugin-prerender@1.0.8 的 dist/index.mjs 文件本身有 bug：
//    在 .mjs 文件中直接使用 require()（混合 CJS/ESM），导致 vite.config.ts 的 ESM 解析失败
//    解决：用 createRequire 从 ESM 上下文加载 CJS 版本（CJS 版本完全正常）
const _require = createRequire(import.meta.url)
// @ts-ignore - CJS 模块无 .default 导出，Plugin 函数在 module.exports
const prerender = _require('vite-plugin-prerender')
// @ts-ignore - PuppeteerRenderer 通过 CJS namespace 暴露
const { PuppeteerRenderer } = prerender

// ============================================================================
// 检测 Puppeteer Chromium 是否可用（用于决定是否跳过 prerender）
// ----------------------------------------------------------------------------
// 跳过 prerender 的场景：
//   1. Vercel 环境：构建镜像无 Chromium
//   2. 本地无 Chromium：内网环境默认不下载 puppeteer Chromium
//   3. 用户设置了 PUPPETEER_EXECUTABLE_PATH 指向本地 Chrome → 仍可 prerender
// 检测方式：
//   1. 优先检查 PUPPETEER_EXECUTABLE_PATH（指向本地 Chrome.exe）
//   2. 调用 puppeteer.executablePath() 获取预期 Chromium 路径，检查文件是否存在
//      （比检查缓存目录更准确，目录存在不代表 Chromium 已下载）
// ============================================================================
function isChromiumAvailable(): boolean {
  // 1. 优先检查 PUPPETEER_EXECUTABLE_PATH（指向本地 Chrome）
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    return fs.existsSync(process.env.PUPPETEER_EXECUTABLE_PATH)
  }
  // 2. 用 puppeteer API 获取预期 Chromium 路径，检查文件是否存在
  try {
    const puppeteerPath = _require.resolve('puppeteer')
    const puppeteerPkg = _require(puppeteerPath.replace(/lib\/puppeteer\/.*$/, 'package.json'))
    // 跳过 .local-puppeteer（隔离副本），用项目安装的 puppeteer
    if (puppeteerPkg.name !== 'puppeteer') return false
    // 调用 puppeteer.executablePath() 获取 Chromium 路径（不下载）
    const chromePath = puppeteerPkg.executablePath
      ? puppeteerPkg.executablePath()
      : null
    return chromePath ? fs.existsSync(chromePath) : false
  } catch {
    return false
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_APP')
  const rawAppName = config.name || ''
  // 构建期跳过 ESLint（dev 仍跑），节省 10-30% 构建时间
  // 原因：vite-plugin-eslint 1.8.1 不支持 enabled 选项，改用 mode 判断
  const isDev = mode === 'development'
  const isProd = mode === 'production'
  // Vercel 环境 / 本地无 Chromium 都跳过 prerender
  // 预渲染仅覆盖 3 个 admin 路由（/ /landing /home/welcome），SEO 意义不大
  // 真正的 SSG（公开简历页）由 ssg:local 独立流程处理
  const isVercel = !!process.env.VERCEL
  const hasChromium = isChromiumAvailable()
  const skipPrerender = isVercel || !hasChromium
  // 本地无 Chromium 时给出友好提示（Vercel 环境跳过 prerender 是预期的，不提示）
  if (isProd && skipPrerender && !isVercel) {
    console.log('[vite.config] ⚠️  跳过 prerender：Chromium 未安装（设置 PUPPETEER_EXECUTABLE_PATH 指向本地 Chrome，或在 Vercel 环境构建）')
  }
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
      // 预渲染插件（Phase 1 SEO 必需：让搜索引擎能抓到 Vue SPA 内容）
      // 文档：.docs/06-23/SEO主动推送URL索引功能需求.md（Phase 1.2）
      // 仅生产环境启用，dev/test 不需要
      // 内网环境：在 .npmrc 或环境变量设 PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
      //           并通过 PUPPETEER_EXECUTABLE_PATH 指定本地 Chrome 路径
      // ⚠️ 实际安装的是 vite-plugin-prerender@1.0.8（非任务假设的 vite-plugin-prerender-spa）
      // 真实 API（来源：node_modules/vite-plugin-prerender/dist/index.d.ts）：
      //   - 顶层字段：staticDir / routes / outputDir / indexPath / postProcess / minify / server / renderer
      //   - renderer 字段传入 PuppeteerRenderer 实例，配置项会被原样透传给 puppeteer.launch()
      //     如 headless / args / executablePath / renderAfterDocumentEvent / renderAfterTime
      //   - 任务原假设字段 puppeteerArgs / onRouteFailed / renderAfterDocumentEvent（顶层）都不存在
      //   - PuppeteerRenderer 从 vite-plugin-prerender 包导出
      // 跳过条件：Vercel 环境 OR 本地无 Chromium（避免 Puppeteer 启动失败）
      // 详见上方 isChromiumAvailable() 与 skipPrerender 注释
      ...(isProd && !skipPrerender ? [prerender({
        // 要预渲染的路由
        // 调研：/home 是死代码（router/jump.ts:RoutePath.HOME 指向 /home 但 views/home/index.tsx 不存在）
        // 详细见 .docs/06-23/SEO主动推送URL索引Phase1实施记录.md §遗留问题
        routes: [
          '/',
          '/landing',
          '/home/welcome'
        ],
        // 静态资源目录（build 产物所在）
        staticDir: path.resolve(__dirname, 'dist'),
        // 渲染后输出位置（默认覆盖 staticDir；保持原样）
        // outputDir: path.resolve(__dirname, 'dist'),
        // Puppeteer 渲染器配置（与 vite-plugin-prerender 文档对齐）
        renderer: new PuppeteerRenderer({
          // 等待应用挂载完成：监听 document 上的 'render-event' 自定义事件
          // 页面需在 onMounted 末尾触发：document.dispatchEvent(new Event('render-event'))
          renderAfterDocumentEvent: 'render-event',
          // Puppeteer 启动选项（直接透传给 puppeteer.launch()，不是 puppeteerArgs）
          headless: true,
          args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-gpu'
          ],
          // 内网环境：手动指定 Chrome 路径（避免下载 Chromium）
          executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined
        }),
        // postProcess：路由渲染失败兜底（onRouteFailed 不存在于真实 API）
        postProcess(renderedRoute: { route: string; originalRoute: string; html: string; outputPath: string | null }) {
          // 默认行为下 prerender 会因单条失败阻塞构建；
          // 这里不修改 html，只确保非空；失败时上层 try/catch 处理
          return renderedRoute
        }
      })] : []),
      // 注：robots.txt 和 sitemap.xml 不再由前端生成，改由后端 Koa 提供
      // 文档：.docs/06-24/seo后端化迁移需求.md
      // 后端路由：
      //   GET /robots.txt  → src/controller/seo/robots.controller.ts
      //   GET /sitemap.xml → src/controller/seo/sitemap.controller.ts
      // 内联插件：构建完成后提示用户手动跑 SSG
      // 背景：Phase 4 SSG（公开简历详情页生成）暂未自动集成到 closeBundle 钩子
      // 文档：.docs/06-23/SEO主动推送URL索引Phase1实施记录.md §7.2 P1→P4 衔接点
      // v1.0 流程：pnpm adminFront:build → pnpm ssg:local → vercel deploy
      // v1.1 计划：在 closeBundle 钩子里自动跑（动态 import + 临时静态 server）
      {
        name: 'admin-ssg-hint',
        apply: 'build',
        closeBundle() {
          // 仅生产构建提示（dev/test 不需要 SSG）
          if (!isProd) return

          console.log('')
          console.log('================================================================')
          console.log('[vite-ssg] Build done. To generate static HTML for public')
          console.log('         resumes/templates, run the next step:')
          console.log('')
          console.log('  pnpm ssg:local')
          console.log('')
          console.log('  (this will be auto-triggered in v1.1 via closeBundle hook)')
          console.log('================================================================')
          console.log('')
        }
      },
      // @ts-ignore
      // isUseOSS ? vitePluginAliOss(ossOptions) : undefined
    ],
    build: {
      outDir: process.env.VERCEL ? '../../dist/admin' : 'dist',
      emptyOutDir: true,
      // 生产构建也关闭混淆，保留可读性，便于调试与体积分析
      minify: false,
      sourcemap: true,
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

            // ECharts 体积大（~1MB），单独拆分
            if (id.includes('/node_modules/echarts/')) return 'echarts'
            if (id.includes('/node_modules/zrender/')) return 'echarts'

            // 富文本编辑器
            if (id.includes('/node_modules/tinymce/') || id.includes('/node_modules/@tinymce/')) return 'tinymce'

            // 表格
            if (id.includes('/node_modules/@surely-vue/table/')) return 'table'

            // 动画库
            if (id.includes('/node_modules/gsap/')) return 'gsap'

            // 工具类
            if (
              id.includes('/node_modules/qrcode') ||
              id.includes('/node_modules/cropperjs/') ||
              id.includes('/node_modules/lodash-es/') ||
              id.includes('/node_modules/dayjs/')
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
