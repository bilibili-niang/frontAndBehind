/**
 * 首页影片聚合 SWR 缓存共享状态（listItems 读路径，2026-10-04 上线时是 ShareService 私有字段；
 * 2026-10-11 下沉本模块：写路径失效（删条目/边、资源下架/软删/硬删）需要 ShareItemService 触达，
 * 直接互引会 service↔service 循环依赖，故状态与失效入口统一放 shared，ShareService 注册重建钩子。
 */

export interface WorksAggregateRow {
  workKey: string
  items: any[]
  rep: any
  hot: number
  latestCreatedAt: string | Date | null
  /** 成员资源行（findWorkShareRows 轻投影，去重后；构建期一次批查并入） */
  members: Array<Record<string, any>>
}

export interface WorksCacheEntry {
  works: WorksAggregateRow[]
  at: number
  refreshing: Promise<void> | null
}

export const worksCacheState: {
  /** TTL 内直返的缓存值；null = 冷启动（getWorksAggregate 走 building 共享构建） */
  cache: WorksCacheEntry | null
  /** 冷启动构建去重：并发请求共享同一次构建（否则 N 个请求各自拉 15k 条目打死 DB） */
  building: Promise<WorksAggregateRow[]> | null
} = { cache: null, building: null }

let rebuild: (() => void) | null = null

/** ShareService 单例创建后注册重算入口（本模块不反向依赖任何 service） */
export function registerWorksRebuild(fn: () => void): void {
  rebuild = fn
}

/**
 * 写路径失效首页影片聚合：标记过期并触发后台重算——旧值仍服务至新值就绪（读路径零阻塞，
 * 首访者拿旧值的窗口从「TTL 5 分钟+惰性」压缩到一次重算时长）。
 * 调用点=删除/隐藏/移动类写操作（deleteItem/removeEdge/mergeItem/资源上下架/软删/硬删等）；
 * 新增/富化类（upsert/adoptExternalMatch）不挂——它们不会产生「列表有卡点开 404」的死卡。
 * 边界：失效发生在后台重算进行中时，本次标记会被重算完成回调以新 at 覆盖，该删除最迟
 * TTL 5 分钟后由自然过期收敛（SWR 兜底），不做链式补标。
 */
export function invalidateWorksCache(): void {
  if (worksCacheState.cache) worksCacheState.cache.at = 0
  rebuild?.()
}
