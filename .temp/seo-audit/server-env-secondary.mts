/**
 * 生产服务器 .env.production 补 PUBLIC_BASE_URL_SECONDARY（2026-11-20 双域名改造）
 *
 * 目的：后端 sitemap/robots/推送按站点分组需要第二个站点域名，
 *       生产容器加载的是服务器本地 .env.production（git 不覆盖的 untracked 文件）。
 *
 * 安全：
 *  - 先 cp 备份为 .env.production.bak-<时间戳>
 *  - 幂等：已含 PUBLIC_BASE_URL_SECONDARY 则跳过
 *  - 只追加一行，不改其他内容
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/seo-audit/server-env-secondary.mts
 * 依赖：python + paramiko（本机已装）
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'

const HOST = '122.51.117.18'
const USER = 'ubuntu'
const PORT = 22
const KEY = 'Iamkaisa.3'

const TARGET_ENV = '/opt/projects/frontAndBehind/backend/apps/crossPlatformBackend/.env.production'
const SECONDARY = 'PUBLIC_BASE_URL_SECONDARY=https://zandian.fight4beauty.com'

/** 用 python + paramiko 执行远程命令（Windows 无 sshpass） */
function runRemote(script: string): { code: number; stdout: string; stderr: string } {
  const py = `
import sys, paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect(${JSON.stringify(HOST)}, port=${PORT}, username=${JSON.stringify(USER)}, password=${JSON.stringify(KEY)}, timeout=20)
stdin, stdout, stderr = c.exec_command(${JSON.stringify(script)}, timeout=60)
out = stdout.read().decode('utf-8', 'replace')
err = stderr.read().decode('utf-8', 'replace')
rc = stdout.channel.recv_exit_status()
c.close()
sys.stdout.write("===RC===\\n" + str(rc) + "\\n===OUT===\\n" + out + "\\n===ERR===\\n" + err)
`
  const res = spawnSync('python', ['-c', py], { encoding: 'utf8', timeout: 90000 })
  if (res.error) throw new Error(`spawn 失败: ${res.error.message}`)
  const all = `${res.stdout || ''}${res.stderr || ''}`
  // 分隔符用非贪婪且不吞后续标记；RC 取第一个匹配
  const rcM = all.match(/===RC===\r?\n(\d+)/)
  const outM = all.match(/===OUT===\r?\n([\s\S]*?)\r?\n===ERR===/)
  const errM = all.match(/===ERR===\r?\n([\s\S]*)$/)
  return {
    code: rcM ? Number(rcM[1]) : -1,
    stdout: outM ? outM[1] : all,
    stderr: errM ? (errM[1] || '') : ''
  }
}

async function main() {
  console.log(`连接 ${USER}@${HOST}:${PORT} …\n`)

  // 1. 现状
  const probe = runRemote(`grep -n "PUBLIC_BASE_URL" ${TARGET_ENV} || echo "(未找到 PUBLIC_BASE_URL)"`)
  console.log('--- 现有 PUBLIC_BASE_URL 配置 ---')
  console.log(probe.stdout.trim())

  if (probe.stdout.includes('PUBLIC_BASE_URL_SECONDARY')) {
    console.log('\nPUBLIC_BASE_URL_SECONDARY 已存在，跳过（幂等）')
    return
  }

  // 2. 备份
  const ts = new Date().toISOString().replace(/[:.]/g, '-')
  const bak = `${TARGET_ENV}.bak-${ts}`
  const backup = runRemote(`cp ${TARGET_ENV} ${bak} && ls -la ${bak}`)
  console.log(`\n--- 备份 ---\n${backup.stdout.trim()}`)
  if (backup.code !== 0) throw new Error(`备份失败: ${backup.stderr}`)

  // 3. 追加
  const append = runRemote(
    `printf '\\n# 第二站点（SEO 双域名改造 2026-11-20）：robots/sitemap/推送按站点各出一份\\n${SECONDARY}\\n' >> ${TARGET_ENV} && grep -n "PUBLIC_BASE_URL" ${TARGET_ENV}`
  )
  console.log(`\n--- 追加后 ---\n${append.stdout.trim()}`)
  if (append.code !== 0) throw new Error(`追加失败: ${append.stderr}`)

  // 4. 确认容器 env 来源与重启提示
  const inspect = runRemote(
    `docker inspect admin-prod --format '{{range .Config.Env}}{{println .}}{{end}}' 2>/dev/null | grep -E "PUBLIC_BASE_URL|NODE_ENV" || echo "(容器未运行或无匹配)"`
  )
  console.log(`\n--- 容器当前 env（重启前）---\n${inspect.stdout.trim()}`)
}

main().catch((e) => {
  console.error('失败:', e.message)
  process.exit(1)
})
