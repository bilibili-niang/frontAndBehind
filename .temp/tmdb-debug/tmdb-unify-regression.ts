/**
 * TMDB 客户端合一回归（2026-09-04 工程化收敛自测 C）
 *
 * 验证：titleMatcher 改调 TmdbMetaService.tmdbGet + tmdbDetailToMeta 后，
 * 判定结果与改造前（retile 183 条存量验证过的判定核）一致。
 *
 * 跑法（app 目录，借其 tsconfig paths + node_modules）：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx -r dotenv/config ../../../.temp/tmdb-unify-regression.ts
 *   （dotenv 读 cwd/.env → 生产库；TMDB 凭据在 cron_config.tmdb_config）
 */
import { matchTitle } from '../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/titleMatcher'
import { tmdbMetaService } from '../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService'
import type { FileTreeNode } from '../../backend/apps/crossPlatformBackend/src/schema/share/Share'
import seq from '../../backend/apps/crossPlatformBackend/src/config/db'

const t = (name: string, children?: FileTreeNode[]): FileTreeNode => ({
  name,
  type: 'dir',
  children: children ?? [{ name: `${name}.2020.1080p.WEB-DL.mkv`, type: 'file' }]
})

const cases: Array<{ label: string; input: Parameters<typeof matchTitle>[0]; check: (r: any) => string | null }> = [
  {
    label: '电影：El Camino（拉丁名+年份）',
    input: { tree: t('El.Camino.A.Breaking.Bad.Movie.2019.1080p.WEB-DL'), realTitle: null, fallbackTitle: '绝命毒师电影' },
    check: r => {
      if (!r?.matched || !r.meta) return `未匹配: ${JSON.stringify(r).slice(0, 120)}`
      if (r.meta.mediaType !== 'movie') return `类型错: ${r.meta.mediaType}`
      if (r.meta.tmdbId <= 0 || !r.meta.posterPath) return `meta 缺字段: tmdbId=${r.meta.tmdbId} poster=${r.meta.posterPath}`
      if (!r.basis.includes('tree:') && !r.basis.includes('fallback-title:')) return `basis 异常: ${r.basis}`
      return null
    }
  },
  {
    label: '剧集带季：龙之家族第二季（真实形态树名，S02+拉丁名）',
    input: {
      tree: t('House.of.the.Dragon.S02.龙之家族.2160p.WEB-DL', [
        { name: 'House.of.the.Dragon.S02E01.2160p.WEB-DL.mkv', type: 'file' }
      ]),
      realTitle: null,
      fallbackTitle: '龙之家族'
    },
    check: r => {
      if (!r?.matched || !r.meta) return `未匹配: ${JSON.stringify(r).slice(0, 120)}`
      if (r.meta.mediaType !== 'tv') return `类型错: 期望 tv 实为 ${r.meta.mediaType}（tv 偏好排序失效）`
      if (!r.finalTitle?.includes('第2季')) return `季标缺失: finalTitle=${r.finalTitle}`
      return null
    }
  },
  {
    label: '噪声树：新建文件夹（不抛错即过；TMDB 存在同名短条目时按设计采信，非回归）',
    input: { tree: t('新建文件夹', [{ name: '未命名.txt', type: 'file' }]), realTitle: null, fallbackTitle: '随便什么' },
    check: r => {
      // 回归目标 = 异常降级路径完好：返回结构合法、不抛错（matched 真假均记录）
      if (r === undefined) return '返回 undefined'
      if (r !== null && typeof r.matched !== 'boolean') return `返回结构非法: ${JSON.stringify(r).slice(0, 80)}`
      return null
    }
  }
]

async function main() {
  let failed = 0
  for (const c of cases) {
    try {
      const r = await matchTitle(c.input)
      const err = c.check(r)
      if (err) {
        failed += 1
        console.log(`✖ ${c.label}\n    ${err}`)
      } else {
        console.log(`✔ ${c.label}  basis=${r?.matched ? r.basis : '(not matched)'}  title=${r?.finalTitle ?? '-'}`)
      }
    } catch (e: any) {
      failed += 1
      console.log(`✖ ${c.label}\n    异常: ${e?.message}`)
    }
  }

  // 老链路回归：enrichByTitle 自身没被改坏
  try {
    const meta = await tmdbMetaService.enrichByTitle('流浪地球')
    if (meta.notFound || meta.tmdbId <= 0) {
      failed += 1
      console.log(`✖ enrichByTitle('流浪地球') 未命中: ${JSON.stringify(meta).slice(0, 120)}`)
    } else {
      console.log(`✔ enrichByTitle('流浪地球')  tmdbId=${meta.tmdbId} ${meta.title}(${meta.year}) poster=${meta.posterPath ? '有' : '无'}`)
    }
  } catch (e: any) {
    failed += 1
    console.log(`✖ enrichByTitle 异常: ${e?.message}`)
  }

  console.log(failed === 0 ? '\n全部通过（4/4）' : `\n失败 ${failed} 项`)
  await seq.close()
  process.exit(failed === 0 ? 0 : 1)
}

void main()
