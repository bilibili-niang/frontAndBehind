/**
 * @zandian/contracts dist 同步单测（防复发 2026-11-20，.docs/11-18/权限体系重建改动记录.md §3 同款坑第三次）
 *
 * 背景：contracts 的 main/exports 指向 dist/index.js（CJS），src 新增/修改后忘记
 * `pnpm --filter @zandian/contracts build` 会拿到旧产物——11-18 code-scope 构建回归、
 * 11-20 PermissionController PERMISSION_CODES undefined 崩溃均为该坑。
 *
 * 断言两层：
 *   ① 文件对应：src 每个 *.ts 在 dist 有同名 *.js（新增模块漏 build 抓得住）；
 *   ② 时效：dist 文件 mtime >= src 文件 mtime（已有模块改内容漏 build 抓得住；
 *      git 同次 checkout 两侧 mtime 同刻，>= 不误报）。
 *
 * 失败即提示：pnpm --filter @zandian/contracts build
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：pnpm test:unit
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const contractsRoot = path.resolve(__dirname, '../../../packages/contracts')
const srcDir = path.join(contractsRoot, 'src')
const distDir = path.join(contractsRoot, 'dist')

test('contracts dist 与 src 同步（缺文件或 dist 过旧则失败）', () => {
  assert.ok(fs.existsSync(srcDir), `src 目录不存在: ${srcDir}`)
  assert.ok(
    fs.existsSync(distDir),
    'contracts/dist 不存在——先执行: pnpm --filter @zandian/contracts build'
  )

  const srcFiles = fs.readdirSync(srcDir).filter(f => f.endsWith('.ts'))
  assert.ok(srcFiles.length > 0, 'src 下无 .ts 文件')

  const stale: string[] = []
  for (const file of srcFiles) {
    const base = file.replace(/\.ts$/, '')
    const distFile = path.join(distDir, `${base}.js`)
    if (!fs.existsSync(distFile)) {
      stale.push(`${file} → dist/${base}.js 缺失`)
      continue
    }
    const srcMtime = fs.statSync(path.join(srcDir, file)).mtimeMs
    const distMtime = fs.statSync(distFile).mtimeMs
    if (distMtime < srcMtime) {
      stale.push(`${file} 的 dist 产物过旧（src mtime > dist mtime）`)
    }
  }

  assert.deepEqual(
    stale,
    [],
    `contracts dist 不同步:\n  ${stale.join('\n  ')}\n修复: pnpm --filter @zandian/contracts build`
  )
})
