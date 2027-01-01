/**
 * 日期包拆条（2027-01-02）
 *
 * 背景：网盘频道每天发「2027年1月1日」这类日期包，实测一个包里是 15~18 部短剧
 * （`2027短剧/1/<剧名>/第N集.mp4`）。这类条目名不是作品名，LLM 入口按占位名跳过，
 * 包内十几部真剧就一直进不了作品库——是 pending 长期收敛不下去的主要残留之一。
 *
 * 做法：按文件树把包内各作品拆成独立条目（标题取树内目录名并做展示清洗），
 * 每部作品在包资源上建一条带路径证据的边，之后交给 LLM 批量识别匹配；
 * 原占位名条目拆完后隐藏（status=0），不再占 pending 队列。
 *
 * 纯函数部分（listWorkCandidates）在 shared/treeTitle.ts；本文件只做「工作项→WorkItem」的映射，
 * 便于单测。
 */
import type { FileTreeNode } from '@/schema/share/Share'
import { cleanDisplayTitle } from '@/service/Share/shared/displayTitle'
import { listWorkCandidates } from '@/service/Share/shared/treeTitle'

/** 拆条产出的作品工作项（与 FilmService.WorkItem 同构的精简形态） */
export interface PackageWorkItem {
  title: string
  mediaType: 'movie' | 'tv'
  evidencePaths: string[]
  contentTypeSource: string
  contentConfidence: number
  extraMeta: Record<string, unknown>
  sizeHint?: string | null
}

export interface PackageSplitPlan {
  /** 包内识别出的作品数 */
  works: PackageWorkItem[]
  /** 因集数太少（疑似样片/花絮）被丢弃的作品数 */
  dropped: number
}

const MIN_VIDEOS_DEFAULT = 3

/**
 * 把一棵包文件树映射成待拆的作品工作项。
 * @param tree 树根（share.fileTree.tree）
 * @param sourceItemId 原占位名条目 id（写进 extraMeta.packageSplitFrom，便于回溯与幂等排查）
 * @param minVideos 单部作品最少视频数，低于该值视为样片丢弃
 */
export function buildPackageSplitPlan(
  tree: FileTreeNode | null | undefined,
  sourceItemId: string,
  minVideos = MIN_VIDEOS_DEFAULT
): PackageSplitPlan {
  const groups = listWorkCandidates(tree as any)
  const works: PackageWorkItem[] = []
  let dropped = 0
  for (const g of groups) {
    if (g.videoCount < minVideos) {
      dropped++
      continue
    }
    const cleaned = cleanDisplayTitle(g.title) || g.title
    works.push({
      title: cleaned,
      mediaType: g.videoCount > 1 ? 'tv' : 'movie',
      evidencePaths: [g.title],
      contentTypeSource: 'package-split',
      contentConfidence: 0.6,
      extraMeta: { packageSplitFrom: sourceItemId, packageSplitVideos: g.videoCount }
    })
  }
  return { works, dropped }
}
