/** 验证树根改造：单文件分享→file 根；目录分享→dir 根（不写库，纯探测回显）。跑法同 import-run.mts。 */
import { verifyPanLink } from '@/service/Share/LinkCheck/panLinkChecker'

const cases: Array<{ label: string; url: string; code?: string }> = [
  { label: '阿里单文件(007金手指)', url: 'https://www.aliyundrive.com/s/qE5abNY4hMu' },
  { label: '阿里目录(9号秘事S9)', url: 'https://www.alipan.com/s/NCp8F39sBM5' },
  { label: '夸克目录(L猎人杀2026)', url: 'https://pan.quark.cn/s/9a7cf3078c02' },
]

for (const c of cases) {
  const r = await verifyPanLink(c.url, { extractCode: c.code ?? null, fetchTree: true })
  const root = r.tree as any
  console.log(
    `\n[${c.label}] linkStatus=${r.linkStatus} reason=${r.reason}`,
  )
  if (!root) {
    console.log('  tree=null')
    continue
  }
  console.log(
    `  根类型=${root.type} 根名="${String(root.name).slice(0, 30)}" 子项=${(root.children ?? []).length} fileCount=${r.fileCount} totalSize=${r.totalSize}`,
  )
  for (const k of (root.children ?? []).slice(0, 3)) {
    console.log(`    - [${k.type}] ${String(k.name).slice(0, 55)}${k.fid ? ' (fid✓)' : ''}${k.size ? ` ${k.size}B` : ''}`)
  }
}
process.exit(0)
