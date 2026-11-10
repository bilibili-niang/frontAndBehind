import { readFileSync, writeFileSync } from 'node:fs'

const file = 'Z:\\frontAndBehind\\.docs\\11-09\\市场情报自动化Workflow需求.md'
let s = readFileSync(file, 'utf8')

const oldLine = '**校验与 clamp**：action 必须在枚举内；`amountSuggestion` 四舍五入到百元档且强制 clamp 至 `maxAmount`（默认 3000），越界记 `riskNotes: "建议幅度超限，已截断"`；`watchedFocus` 仅校验数组形状（symbol 必须属于关注清单）'
const newLine = '**校验与 clamp**：action 必须在枚举内；`amountSuggestion` 四舍五入到百元档且强制 clamp 至 `maxAmount`（默认 3000），越界记 `riskNotes: "建议幅度超限，已截断"`；`watchedFocus` 仅校验数组形状（symbol 必须属于关注清单；**2026-11-10 口径修订：白名单为全方向 watched 并集**——移动端市场自选引入全局关注语义，跨方向标的结论不再被拒，实现见 MarketService.getWatchedSymbols）'

if (!s.includes(oldLine)) {
  console.log('未找到目标行（编码或文本漂移）')
  process.exit(1)
}
s = s.replace(oldLine, newLine)
writeFileSync(file, s)
console.log('§8 白名单口径已修订')
