// 一次性脚本：把全仓 --ease-out / --default-transition-duration / --font-weight-* 幽灵变量
// 替换为 settings.scss 中已落地的语义化 token。精确字符串匹配，不碰其他内容。
import fs from 'node:fs'
import path from 'node:path'

const root = 'Z:/frontAndBehind'

const files = [
  'frontApps/apps/admin/src/components/landing/LandingHeader.scss',
  'frontApps/apps/admin/src/components/MessageBell/index.scss',
  'frontApps/apps/admin/src/views/holiday/index.scss',
  'frontApps/apps/admin/src/views/quiz/index.scss',
  'frontApps/packages/ui/src/components/timePicker/style.scss',
  'frontApps/apps/admin/src/views/tools/time-calculator/index.scss',
  'frontApps/apps/admin/src/views/tools/index.scss',
  'frontApps/apps/admin/src/views/share/components/ContentList/index.scss',
  'frontApps/apps/admin/src/components/landing/HotResourcesSection.scss',
  'frontApps/apps/admin/src/components/landing/HeroSection.scss',
  'frontApps/apps/admin/src/views/tools/components/ContentMemoShell/index.scss',
  'frontApps/apps/admin/src/views/share/work/index.scss',
  'frontApps/apps/admin/src/views/ai-quiz/index.scss',
  'frontApps/apps/admin/src/components/landing/ToolMegaMenu/index.scss',
  'frontApps/apps/admin/src/components/ToolPageShell/toolPlain.scss',
  'frontApps/apps/admin/src/components/ToolPageShell/index.scss',
  'frontApps/packages/styles/src/atomic/surface.scss'
]

// 兜底值反推语义：ease -> 统一交互曲线；200ms -> 标准；150ms -> 快速档；
// bold 的 600 归 semibold、700 归 bold；其余按档位原名。
const map = [
  ['var(--ease-out, ease)', 'var(--interaction-easing)'],
  ['var(--default-transition-duration, 0.2s)', 'var(--interaction-transition)'],
  ['var(--default-transition-duration, 150ms)', 'var(--interaction-transition-fast)'],
  ['var(--font-weight-bold, 600)', 'var(--font-weight-semibold)'],
  ['var(--font-weight-bold, 700)', 'var(--font-weight-bold)'],
  ['var(--font-weight-medium, 500)', 'var(--font-weight-medium)'],
  ['var(--font-weight-regular, 400)', 'var(--font-weight-regular)'],
  ['var(--font-weight-semibold, 600)', 'var(--font-weight-semibold)'],
  // surface.scss：裸引用未定义变量，整条 transition 静默失效（真实 bug）
  ['var(--default-transition-duration)', 'var(--interaction-transition)'],
  ['var(--ease-out)', 'var(--interaction-easing)']
]

let total = 0
for (const rel of files) {
  const file = path.join(root, rel)
  let src = fs.readFileSync(file, 'utf8')
  let changed = 0
  for (const [from, to] of map) {
    const parts = src.split(from)
    const n = parts.length - 1
    if (n > 0) {
      src = parts.join(to)
      changed += n
    }
  }
  if (changed > 0) {
    fs.writeFileSync(file, src)
    console.log(`${String(changed).padStart(2)}  ${rel}`)
    total += changed
  }
}
console.log(`TOTAL: ${total} replacements`)
