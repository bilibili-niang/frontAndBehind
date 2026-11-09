// 一次性脚本：修正 port-manager.test.ts 文件头注释（缺陷→修复回归）
const fs = require('fs')
const p = 'backend/.test/crossPlatformBackend/unit/utils/port-manager.test.ts'
let s = fs.readFileSync(p, 'utf8')

// 以行首编号为锚，逐行替换（避开不可见字符差异）
const lines = s.split('\n')
const map = {
  3: null // 占位说明：下方按行号（1-based）覆盖
}
// 行号来自 ops_read_files（1-based）：7,9,12,13,14
const idx7 = 7 - 1, idx9 = 9 - 1, idx12 = 12 - 1, idx13 = 13 - 1, idx14 = 14 - 1
if (!lines[idx7].includes('③')) throw new Error('锚点 ③ 不匹配：' + lines[idx7])
if (!lines[idx9].includes('⑤')) throw new Error('锚点 ⑤ 不匹配：' + lines[idx9])
if (!lines[idx12].includes('⚠️')) throw new Error('锚点 ⚠️ 不匹配：' + lines[idx12])

lines[idx7] = ' * ③ parseWindowsNetstat：真实 netstat 行（IP:port）命中+去重+端口语义边界（2026-11-09 正则修复回归）；'
lines[idx9] = ' * ⑤ 本机回环真实监听：getPortProcessInfo 能发现占用进程（修复回归）；'
lines[idx12] = ' * ✅ 产码缺陷已修复（2026-11-09 用户授权）：parseWindowsNetstat 原正则 \\s[:.]PORT\\s 要求端口前是空白，'
lines[idx13] = ' *    真实 netstat -ano 输出 `127.0.0.1:PORT`（端口前是 IP 尾字符）永不命中 → Windows 探测恒空、'
lines[idx14] = ' *    handlePortConflict 恒 retry（占用进程从未被发现）。已改为 [:.]PORT\\s，③⑤ 为修复回归用例。'

fs.writeFileSync(p, lines.join('\n'))
console.log('HEADER_OK')
