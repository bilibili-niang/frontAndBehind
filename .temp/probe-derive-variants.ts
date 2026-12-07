import { cleanSearchQuery } from '../backend/apps/crossPlatformBackend/src/service/Share/ItemAutoMatchService/cleanTitle'
// 复刻 deriveTitleVariants（ItemEnrichJob.ts:39，已逐行对照）
export function deriveTitleVariants(title: string): string[] {
  const cleaned = cleanSearchQuery(title)
  const variants = cleaned && cleaned !== title.trim() ? [cleaned, title] : [title]
  const t = title.trim()
  const stripped = t
    .replace(/\s*(第[0-9一二三四五六七八九十]{1,3}\s*[-~—至]\s*[0-9一二三四五六七八九十]{1,3})?[季部]\s*(完结|全[0-9一二三四五六七八九十]{1,4})?$/g, '')
    .replace(/\s*[Ss]\d{1,2}\s*([-—~至]\s*[Ee]?\d{1,3})?\s*$/g, '')
    .replace(/\s*\d{1,4}\s*[-~—至]\s*\d{1,4}$/g, '')
    .replace(/\s*[+＋].*$/g, '')
    .replace(/\s*(系列|合集|大全|精选)$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  if (stripped.length >= 2 && stripped !== t) variants.push(stripped)
  return variants
}
const cases = ['看不见的城市 Cidade Invisível 第1季', '死前欲望清单 HDR 第1季', '钢琴家 HDR 杜比视界', '普通人 Ordinary Person 2017 Viu -ZmWeb', '鸟女 Sisters in Arms 2017 0-CSWEB']
for (const c of cases) console.log(c, '=>', JSON.stringify(deriveTitleVariants(c)))
