/**
 * 企业级分片覆盖率 runner（2026-11-09 收口引入）
 *
 * 背景：c8 一体式包裹 `pnpm test` 三阶段链（&&）时，任一阶段失败（如本机网络抖动打死
 * int/http 的远程库连接）会导致后续阶段整体不跑，覆盖率报告塌陷（controller 0%）
 * 且已跑阶段的数据一并丢弃——对网络不稳定环境极不友好。
 *
 * 方案（标准 CI 分片模式）：三阶段共享 NODE_V8_COVERAGE 目录逐段采集（原生 V8 覆盖，
 * 阶段失败只丢该阶段、已采数据保留），最后 `c8 report` 一次性合并 + 门禁判定。
 * 单阶段失败可 `node run-coverage.cjs --stage=http` 独立补跑后再出报告。
 *
 * 门槛：实测基线下浮 2pt 锁定（防倒退），可用 COV_LINES/COV_BRANCHES/COV_FUNCS 覆盖。
 */
const { spawnSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const APP = path.resolve(__dirname, '../../../apps/crossPlatformBackend')
const COV_TMP = path.join(APP, 'coverage', 'tmp')
const ONLY = process.argv[2] && process.argv[2].startsWith('--stage=') ? process.argv[2].split('=')[1] : null

const STAGES = [
  { name: 'unit', script: 'test:unit', timeout: 15 * 60 * 1000 },
  { name: 'int', script: 'test:int', timeout: 30 * 60 * 1000 },
  { name: 'http', script: 'test:http', timeout: 60 * 60 * 1000 } // c8 插桩下 http 单文件可达 60-90s（faker 等纯 CPU 生成被放大）
]

const GATE = {
  lines: Number(process.env.COV_LINES || 47),
  branches: Number(process.env.COV_BRANCHES || 70),
  functions: Number(process.env.COV_FUNCS || 55)
}

function main() {
  if (!ONLY) {
    fs.rmSync(COV_TMP, { recursive: true, force: true })
  }
  fs.mkdirSync(COV_TMP, { recursive: true })

  const failed = []
  for (const s of STAGES) {
    if (ONLY && s.name !== ONLY) continue
    console.log(`\n========== [cov-shard] ${s.name}（NODE_V8_COVERAGE 累积采集）==========`)
    const r = spawnSync('pnpm', [s.script], {
      cwd: APP,
      env: { ...process.env, NODE_ENV: 'test', NODE_V8_COVERAGE: COV_TMP },
      stdio: 'inherit',
      shell: true,
      timeout: s.timeout
    })
    if (r.status !== 0) {
      failed.push(s.name)
      console.log(`[cov-shard] ⚠️ ${s.name} 阶段失败（exit ${r.status}）——已采覆盖率保留，继续后续阶段`)
    } else {
      console.log(`[cov-shard] ✅ ${s.name} 完成`)
    }
  }

  console.log('\n========== [cov-shard] c8 report 合并 + 门禁 ==========')
  const rep = spawnSync(
    'pnpm',
    [
      'exec', 'c8', 'report',
      '--temp-directory', COV_TMP,
      '--all', '--src', 'src',
      '--reporter', 'text', '--reporter', 'lcov',
      '--check-coverage',
      '--lines', String(GATE.lines),
      '--branches', String(GATE.branches),
      '--functions', String(GATE.functions)
    ],
    { cwd: APP, env: process.env, stdio: 'inherit', shell: true }
  )

  const merged = rep.status === 0
  console.log(`\n[cov-shard] 阶段失败: ${failed.length ? failed.join(', ') : '无'}；门禁: ${merged ? '通过' : '未通过'}`)
  process.exit(merged && failed.length === 0 ? 0 : 1)
}

main()
