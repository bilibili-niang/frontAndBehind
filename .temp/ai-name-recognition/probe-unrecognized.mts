/**
 * 只读探针：从生产库未识别样本中验证新查询词能否命中 TMDB
 * 不写任何库、不写缓存（直接调 tmdbGet 搜索，不走 enrichByTitle）
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/ai-name-recognition/probe-unrecognized.mts
 */
import { normalizeWorkQueryTitle } from '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/enrich'
import { tmdbMetaService } from '../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService'
import { initDatabase } from '../../backend/apps/crossPlatformBackend/src/utils/database-check'

await initDatabase()

// 来源：share.aiReviewResult.works 中 notFound=true / confidence<=0.5 的真实样本
const samples = [
  { share: '抓特务',           work: 'Zte五 4K.mp4',                    evidence: 'Zte五/4K.mp4' },
  { share: '抓特务',           work: '8-28-zhua 4K_HDR_60.mp4',         evidence: '8-28-zhua/4K_HDR_60.mp4' },
  { share: '这个杀手不太冷',   work: '这个杀手不太冷 导演剪辑版',        evidence: 'Top002.这个杀手不太冷(导演剪辑版).Leon.aka.The.Professional...' },
  { share: '银翼杀手',         work: '银翼杀手 导演剪辑版',              evidence: 'Blade.Runner.1982.The.Final.Cut...' },
  { share: '地平线',           work: '地平线',                          evidence: 'Horizon.An.American.Saga.Chapter.1.2024...' },
  { share: '绝命毒师',         work: '绝命毒师 电影版',                  evidence: '绝-M-D师全套/绝M-D师电影.mp4' },
  { share: '哆啦A梦剧场版',    work: '哆啦A梦剧场版 合集',               evidence: 'D哆啦A梦剧场版合集/哆啦A梦剧场版 44部合集...' },
  { share: '豪斯医生',         work: '豪斯医生 天鹅挽歌 特辑',           evidence: '豪斯医生 1-8季/特辑.天鹅挽歌...' },
  { share: '动物兄弟',         work: '动物兄弟 第一季 字幕文本',         evidence: 'Wild.Kratts.S01E01...txt' },
  { share: '王冠',             work: '王冠之心OL 豪华版 V2.0.7',         evidence: 'HeartOfCrownOnline.exe' },
  { share: '1227',             work: '20211227',                        evidence: '20211227.mp4' },
  { share: '侏罗纪世界2',      work: '69.png',                          evidence: '69.png/69.png' },
]

function topTitles(results: any[] | undefined, n = 3): string {
  return (results ?? []).slice(0, n)
    .map((r: any) => `${r.title || r.name}${r.release_date || r.first_air_date ? '(' + String(r.release_date || r.first_air_date).slice(0, 4) + ')' : ''}`)
    .join(' / ') || '(空)'
}

for (const s of samples) {
  const oldQ = s.work.trim()
  const newQ = normalizeWorkQueryTitle(oldQ, s.share)
  let movie = '(失败)', tv = '(失败)'
  try {
    const [m, t] = await Promise.all([
      tmdbMetaService.tmdbGet('/3/search/movie', { query: newQ, language: 'zh-CN', page: '1' }),
      tmdbMetaService.tmdbGet('/3/search/tv', { query: newQ, language: 'zh-CN', page: '1' }),
    ])
    movie = topTitles(m?.results)
    tv = topTitles(t?.results)
  } catch (e: any) {
    movie = tv = `ERR ${String(e?.message || e).slice(0, 60)}`
  }
  console.log(`分享标题: ${s.share}`)
  console.log(`  旧查询: ${JSON.stringify(oldQ)}`)
  console.log(`  新查询: ${JSON.stringify(newQ)}`)
  console.log(`  电影 top3: ${movie}`)
  console.log(`  剧集 top3: ${tv}`)
  console.log('')
}
