#!/usr/bin/env node
/**
 * 同步后端产物到 Electron 打包镜像 (server/)。
 *
 * 背景：
 * - Electron 打包后通过 extraResources 把 server/ 镜像打进 resources/server/。
 * - 后端运行时依赖后端 dist + 后端 npm 依赖 + @behind/{common,utils} workspace 包产物 + .env。
 * - pnpm 默认 .pnpm/ 隔离布局会让 electron-builder 拷贝出断链 symlink，必须用 hoisted 模式。
 * - @behind/* 源码 package.json 的 main 指向 src/index.ts，Node 加载不了 .ts，需 patch 指 dist。
 * - hoisted 重装会把未在 package.json 声明的 @behind/* 当 orphan 清掉，必须 install 之后恢复。
 *
 * 使用：
 *   node ./scripts/sync-server-for-electron.cjs
 * 然后跑：
 *   pnpm fileManagerFront:build:electron
 */

const path = require('path')
const fs = require('fs')
const { execSync } = require('child_process')

const ROOT = path.resolve(__dirname, '../../../../')
const BACKEND_APP = path.join(ROOT, 'backend/apps/fileManagerServer')
const BACKEND_PKG_SHARED = path.join(ROOT, 'backend/packages/shared')
const BACKEND_PKG_UTILS = path.join(ROOT, 'backend/packages/utils')
const FRONT_APP = path.join(__dirname, '..')
const SERVER_DIR = path.join(FRONT_APP, 'server')
const SERVER_DIST = path.join(SERVER_DIR, 'dist')
const SERVER_NODE_MODULES = path.join(SERVER_DIR, 'node_modules')
const SERVER_BEHIND = path.join(SERVER_NODE_MODULES, '@behind')
const SERVER_ENV = path.join(SERVER_DIR, '.env')
const BACKEND_ENV = path.join(BACKEND_APP, '.env')

function log(msg) {
  console.log(`[sync-server] ${msg}`)
}

function rmrf(p) {
  if (fs.existsSync(p)) {
    fs.rmSync(p, { recursive: true, force: true })
  }
}

function cp(src, dst) {
  fs.cpSync(src, dst, { recursive: true, dereference: true, force: true })
}

function run(cmd, cwd) {
  log(`$ ${cmd}`)
  execSync(cmd, { cwd: cwd || ROOT, stdio: 'inherit' })
}

/**
 * 后端 tsc 当前存在一批遗留类型错误（noEmitOnError: false 已配），但产物仍生成。
 * 这里容忍 exit code，产物存在即视为成功。
 */
function runBackendBuild() {
  log('$ pnpm fileManagerBackend:build (容忍 tsc 退出码, 产物存在即可)')
  try {
    execSync('pnpm fileManagerBackend:build', { cwd: ROOT, stdio: 'inherit' })
  } catch (err) {
    log(`build 命令退出码 ${err.status}，检查 dist 产物是否生成...`)
  }
  const mainJs = path.join(BACKEND_APP, 'dist/main.js')
  if (!fs.existsSync(mainJs)) {
    throw new Error(`后端 dist/main.js 未生成: ${mainJs}`)
  }
  log(`后端 dist OK: ${mainJs}`)
}

function patchBehindPackageJson(pkgPath) {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
  pkg.main = './dist/index.js'
  pkg.module = './dist/index.js'
  if (pkg.exports && pkg.exports['.']) {
    pkg.exports['.'] = {
      types: pkg.exports['.'].types || './src/index.ts',
      default: './dist/index.js'
    }
  }
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
}

async function main() {
  log('Step 1/6: 构建后端 (含 @behind/common + @behind/utils) ...')
  runBackendBuild()

  log('Step 2/6: 同步 dist/ ...')
  rmrf(SERVER_DIST)
  fs.mkdirSync(SERVER_DIST, { recursive: true })
  cp(path.join(BACKEND_APP, 'dist'), SERVER_DIST)

  log('Step 3/6: 同步 @behind/{common,utils} 产物 ...')
  rmrf(SERVER_BEHIND)
  fs.mkdirSync(path.join(SERVER_BEHIND, 'common'), { recursive: true })
  fs.mkdirSync(path.join(SERVER_BEHIND, 'utils'), { recursive: true })
  cp(path.join(BACKEND_PKG_SHARED, 'dist'), path.join(SERVER_BEHIND, 'common/dist'))
  cp(path.join(BACKEND_PKG_SHARED, 'package.json'), path.join(SERVER_BEHIND, 'common/package.json'))
  cp(path.join(BACKEND_PKG_UTILS, 'dist'), path.join(SERVER_BEHIND, 'utils/dist'))
  cp(path.join(BACKEND_PKG_UTILS, 'package.json'), path.join(SERVER_BEHIND, 'utils/package.json'))
  patchBehindPackageJson(path.join(SERVER_BEHIND, 'common/package.json'))
  patchBehindPackageJson(path.join(SERVER_BEHIND, 'utils/package.json'))

  log('Step 4/6: 安装 server 生产依赖 (hoisted 平铺, 避免 .pnpm symlink 被打断) ...')
  rmrf(SERVER_NODE_MODULES)
  rmrf(path.join(SERVER_DIR, 'pnpm-lock.yaml'))
  run(
    'pnpm install --prod --ignore-workspace --config.node-linker=hoisted --config.confirmModulesPurge=false',
    SERVER_DIR
  )

  log('Step 5/6: 重新放回 @behind/* 产物 (hoisted install 会清掉非声明目录) ...')
  rmrf(SERVER_BEHIND)
  fs.mkdirSync(path.join(SERVER_BEHIND, 'common'), { recursive: true })
  fs.mkdirSync(path.join(SERVER_BEHIND, 'utils'), { recursive: true })
  cp(path.join(BACKEND_PKG_SHARED, 'dist'), path.join(SERVER_BEHIND, 'common/dist'))
  cp(path.join(BACKEND_PKG_SHARED, 'package.json'), path.join(SERVER_BEHIND, 'common/package.json'))
  cp(path.join(BACKEND_PKG_UTILS, 'dist'), path.join(SERVER_BEHIND, 'utils/dist'))
  cp(path.join(BACKEND_PKG_UTILS, 'package.json'), path.join(SERVER_BEHIND, 'utils/package.json'))
  patchBehindPackageJson(path.join(SERVER_BEHIND, 'common/package.json'))
  patchBehindPackageJson(path.join(SERVER_BEHIND, 'utils/package.json'))

  log('Step 6/6: 同步 .env ...')
  if (fs.existsSync(BACKEND_ENV)) {
    cp(BACKEND_ENV, SERVER_ENV)
  } else {
    log(`WARN: ${BACKEND_ENV} 不存在, 跳过 .env 同步`)
  }

  log('Done.')
  log('下一步: pnpm fileManagerFront:build:electron  (vite build + electron-builder)')
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})