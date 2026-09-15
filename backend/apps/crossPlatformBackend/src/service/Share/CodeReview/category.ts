/**
 * 代码审查器 - 分类/形态判定（纯函数）
 *
 * 来源：.docs/09-15/AI审查代码化与多作品展示需求.md §5.2
 * 对标 AI 审查「审查 1：分类」：判断依据优先级 文件扩展名与目录结构 > 目录命名 > 分享标题。
 * 分类 slug 枚举动态注入（shareCategory 表实查），代码引擎按 slug/名称关键词匹配；
 * 站点当前实际仅 pan-resource 一个分类 → 兜底链：kind 映射 slug → pan-resource → other。
 */
import type { TreeStats } from './works'

export interface CategoryVerdict {
  kind: string
  category: string
  categoryConfidence: number
  categoryEvidence: string[]
  rules: string[]
}

/** kind → 分类 slug/name 关键词（英 slug 直接命中，中文名包含匹配） */
const KIND_SLUG_HINTS: Record<string, string[]> = {
  movie: ['movie', 'film', '电影', '影视'],
  tv: ['tv', 'series', '剧集', '电视剧', '影视'],
  game: ['game', '游戏'],
  book: ['book', 'ebook', '书', '图书', '电子书'],
  software: ['software', 'soft', '软件'],
  course: ['course', '课程', '教程', '教育'],
  music: ['music', '音乐', '音频']
}

/**
 * 分类判定：扩展名主形态 → kind；kind 关键词映射到动态枚举 slug。
 * 置信度：kind 有值且 slug 直接命中 0.85 / 落 pan-resource 兜底 0.5 / other 0.3。
 */
export function judgeCategory(input: {
  stats: TreeStats
  title: string
  rootName: string
  /** works 提取产物的主 kind（多数作品形态），缺省 null */
  dominantWorkKind?: string | null
  categories: Array<{ slug: string; name: string }>
}): CategoryVerdict {
  const { stats, title, rootName, dominantWorkKind, categories } = input
  const rules: string[] = []

  // ---- kind：扩展名统计优先，works 主形态次之，标题关键词兜底 ----
  const blob = `${rootName} ${title}`
  let kind = 'other'
  let evidence: string[] = []
  if (stats.video > 0) {
    kind = stats.seasonMarked > 0 || stats.episodeMarked > 0 ? 'tv' : 'movie'
    evidence = [`${stats.video} 个视频文件`]
    rules.push(`kind:video-ext`)
  } else if (stats.audio > 0) {
    kind = 'music'
    evidence = [`${stats.audio} 个音频文件`]
    rules.push('kind:audio-ext')
  } else if (stats.ebook > 0) {
    kind = 'book'
    evidence = [`${stats.ebook} 个电子书文件`]
    rules.push('kind:ebook-ext')
  } else if (stats.software > 0) {
    kind = 'software'
    evidence = [`${stats.software} 个安装包`]
    rules.push('kind:software-ext')
  } else if (stats.archive > 0 || stats.doc > 0) {
    for (const [k, hints] of Object.entries(KIND_SLUG_HINTS)) {
      if (hints.some((w) => blob.toLowerCase().includes(w))) {
        kind = k
        evidence = [`${stats.archive} 个压缩包`, `命名含「${k}」`]
        rules.push('kind:name-keyword')
        break
      }
    }
  }
  // 游戏常以 exe 安装包形态分发：命名含游戏关键词时覆盖 software → game
  if (kind === 'software' && /游戏|game/i.test(blob)) {
    kind = 'game'
    evidence = [...evidence, '命名含「游戏」']
    rules.push('kind:game-name-override')
  }
  if (kind === 'movie' && stats.courseMarked > 0) {
    kind = 'course'
    evidence = ['视频按讲/课时组织']
    rules.push('kind:course-marker')
  }
  if (kind === 'other' && dominantWorkKind && dominantWorkKind !== 'other') {
    kind = dominantWorkKind
    evidence = [`作品形态 ${dominantWorkKind}`]
    rules.push('kind:works-dominant')
  }

  // ---- category：kind 关键词 → 动态枚举 ----
  const hints = KIND_SLUG_HINTS[kind] ?? []
  const hit = categories.find((c) => hints.some((h) => c.slug.toLowerCase().includes(h) || c.name.includes(h)))
  if (hit) {
    rules.push(`category:kind-map:${hit.slug}`)
    return { kind, category: hit.slug, categoryConfidence: 0.85, categoryEvidence: evidence, rules }
  }
  const pan = categories.find((c) => c.slug === 'pan-resource')
  if (pan) {
    rules.push('category:pan-fallback')
    return { kind, category: pan.slug, categoryConfidence: 0.5, categoryEvidence: [...evidence, '无专属分类，落网盘资源兜底'], rules }
  }
  rules.push('category:other')
  return { kind, category: 'other', categoryConfidence: 0.3, categoryEvidence: [...evidence, '无法判定分类'], rules }
}
