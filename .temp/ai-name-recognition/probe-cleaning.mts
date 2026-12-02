/**
 * 只读探针：验证「资源名带特殊符号 → 清洗后不可识别」假设
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/ai-name-recognition/probe-cleaning.mts
 * 数据来源：生产库 aiReviewResult.works 中 confidence=0.5 的真实失败样本
 */
import { cleanName } from '../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/titleMatcher'
import { stripReleaseNoise } from '../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService'

const samples = [
  'Zte五 4K.mp4',                    // 生产库：抓取「抓特务」，works 原文
  '8-28-zhua 4K_HDR_60.mp4',         // 生产库：抓取「抓特务」，works 原文
  'Y一念永恒',                        // 生产库：works 原文（前缀单字母）
  'S 神偷丨奶爸丨4（2024）',           // 生产库：分享标题，丨分隔
  '07 MG X姓L琅Y琊Z之N南C朝G贵G公Z子 J金Z泽&L李X汐W微2026', // 生产库：matchEvidence 中的清洗残留
  '鬼灭★之刃',                        // 构造：中缀装饰符
  '【独家】鬼灭之刃【4K国语】',        // 构造：前后缀噪声
  '纸\u200B钞\u200D屋',               // 构造：零宽字符
  '「鬼灭之刃」',                     // 构造：直角引号
]

console.log('样本'.padEnd(62) + ' | cleanName → | stripReleaseNoise →')
for (const s of samples) {
  console.log(s.padEnd(60) + ' | ' + JSON.stringify(cleanName(s)).padEnd(28) + ' | ' + JSON.stringify(stripReleaseNoise(s)))
}
