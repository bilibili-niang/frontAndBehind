/**
 * B11 修复验证脚本：对比抽取后的 messageParser.parseLogLine 与
 * MessageBell/index.tsx 内联原实现（迁移前快照）的行为一致性。
 * 运行：cd frontApps/apps/admin && pnpm exec tsx ../../../.temp/b11-message-parser-verify/verify.ts
 */
import { parseLogLine } from '../../frontApps/apps/admin/src/utils/messageParser'

// 原实现镜像（MessageBell/index.tsx 迁移前逐字符快照，2026-11-03 修复前状态）
interface ParsedLine {
  kind: 'start' | 'finish' | 'item' | 'raw'
  no?: string
  id?: string
  platform?: string
  updated?: boolean
  fileCount?: string
  reason?: string
  text: string
}
const legacyParseLogLine = (message: string): ParsedLine => {
  if (/任务启动|已开始/.test(message)) {
    return { kind: 'start', text: message.replace(/^.*?(任务启动|已开始)\s*/, '').replace(/jobId=\S+\s*/, '').trim() }
  }
  if (/任务完成|导入完成|刮削完成|检测完成|刷新完成/.test(message)) {
    return { kind: 'finish', text: message.replace(/^.*?完成\s*/, '').replace(/jobId=\S+\s*/, '').trim() }
  }
  const m = /\[(\d+)\/(\d+)\]\s*(?:id=(\S+)\s*)?(.*)$/.exec(message)
  if (m) {
    const rest = m[4] || ''
    const kv = (key: string) => new RegExp(`${key}=(\\S+)`).exec(rest)?.[1]
    const reason = /reason=(.*)$/.exec(rest)?.[1] ?? ''
    const leftover = rest
      .replace(/platform=\S+/g, '')
      .replace(/updated=\S+/g, '')
      .replace(/fileCount=\S+/g, '')
      .replace(/truncated=\S+/g, '')
      .replace(/reason=.*$/g, '')
      .trim()
    return {
      kind: 'item',
      no: `${m[1]}/${m[2]}`,
      id: m[3],
      platform: kv('platform'),
      updated: kv('updated') === 'true',
      fileCount: kv('fileCount'),
      reason,
      text: leftover
    }
  }
  return { kind: 'raw', text: message }
}

const cases = [
  '链接检测任务启动 jobId=job_abc123 共 10 条',
  '文件树刷新任务已开始 jobId=job_xxx',
  '链接检测任务完成：有效 8 / 失效 2，共 10 条 jobId=job_abc123',
  '[3/10] id=share_001 platform=QUARK updated=true fileCount=5 reason=标题不符 已跳过',
  '[7/12] platform=BBS updated=false fileCount=null reason=-',
  '一条完全不带结构的日志',
  '导入完成：新增 3 条',
  'TMDB 匹配中 [1/4] id=share_9 platform=QUARK updated=false fileCount=- reason=无匹配结果'
]

let failed = 0
for (const c of cases) {
  const expected = legacyParseLogLine(c)
  const actual = parseLogLine(c)
  const same = JSON.stringify(expected) === JSON.stringify(actual)
  if (!same) failed++
  console.log(`${same ? 'PASS' : 'FAIL'} | ${c}`)
  if (!same) {
    console.log('  legacy:', JSON.stringify(expected))
    console.log('  new   :', JSON.stringify(actual))
  }
}
console.log(failed === 0 ? `\nALL ${cases.length} CASES PASS` : `\n${failed}/${cases.length} CASES FAILED`)
process.exit(failed === 0 ? 0 : 1)
