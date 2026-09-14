/**
 * Share model - 分享主表
 *
 * Story: 1-2-schema-model (AC #2, #3, #4, #5, #7)
 * 字段定义：PRD v0.1 §3.3.1
 */

import { Table, Column, DataType, Model, PrimaryKey } from 'sequelize-typescript'
import { v4 as uuidv4 } from 'uuid'

export interface ShareAttributes {
  id: string
  userId: string
  title: string
  url: string
  urlHash: string
  platform: string
  categoryId: string
  extractCode: string | null
  status: number
  /** 链接健康状态：0=未检测 / 1=有效 / 2=失效 / 3=检测异常（网络/风控）。与运营状态 status 正交 */
  linkStatus: number
  /** 最后一次复检时间（含检测异常的尝试，每次检测都刷新） */
  linkCheckedAt: Date | null
  /** 最近一次检测的判定依据原文，用于排查误判 */
  linkCheckReason: string | null
  viewCount: number
  /** 来源类型：'manual' = 用户手动发布, 'crawl' = 网盘爬取 */
  sourceType: string
  /** 关联的爬取任务 ID（仅 sourceType='crawl' 时有值） */
  taskId: string | null
  /** 搜索关键词（仅 crawl 来源有值） */
  searchQuery: string | null
  /** 链接来源标记：search_url = 搜索结果URL, search_text = 搜索结果文本 */
  source: string | null
  /** 网盘分享内容文件树（crawl 来源探测产物）：{ version, tree, fileCount, totalSize, probedAt } */
  fileTree: FileTreeColumn | null
  /** TMDB 影视元数据（标题富化产物）：{ tmdbId, mediaType, title, posterPath, ... , retrievedAt } */
  tmdbMeta: TmdbMetaColumn | null
  /** 提取码找回命中页沉淀（找回任务旁路产物）：RecoveryPageRecord[] */
  recoveryPages: RecoveryPageRecord[] | null
  /** 是否手动匹配 TMDB（手动绑定后为 true，自动匹配逻辑跳过） */
  manualMatch: boolean
  /** AI 审查状态（.temp/share-ai-review 脚本写入）：passed / offline_illegal / unbound / suspicious / failed */
  aiReviewStatus: string | null
  /** AI 审查结果（JSON）：分类/匹配/违法三项结论 + 证据链 + works 作品清单（含完整 TMDB 元数据） */
  aiReviewResult: Record<string, any> | null
  /** AI 审查时间 */
  aiReviewedAt: Date | null
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

/**
 * share.fileTree 列存储结构（2026-09-03 爬取内容探测）
 * tree 节点：{ name, type: 'dir'|'file', size?, children? }
 */
export interface FileTreeColumn {
  /** 结构版本号，字段演进时递增 */
  version: number
  /** 目录树根节点（单文件夹包裹的分享，根即该文件夹） */
  tree: FileTreeNode | null
  /** 文件+目录总数（平台 API 直出，树被截断时以它为准） */
  fileCount: number | null
  /** 全部文件字节总和（平台不给或部分给时为 null） */
  totalSize: number | null
  /** 探测时间 ISO 字符串 */
  probedAt: string
  /** 树是否因上限被截断（深度/条目超限） */
  truncated: boolean
}

export interface FileTreeNode {
  name: string
  type: 'dir' | 'file'
  /** 文件字节大小；目录无此字段 */
  size?: number
  children?: FileTreeNode[]
}

/**
 * share.recoveryPages 列存储结构（2026-09-09 FR-2 提取码找回命中页沉淀）
 * 每个反搜命中页一条记录；未命中收录页时写一条 outcome 摘要（pageUrl 为空串）。
 * 追加带上限：按 jobId 分组保留最近 5 次任务（写入方 SharePasscodeRecoveryService）
 */
export interface RecoveryPageRecord {
  /** 找回任务 ID（同一任务的记录成组，截断按组保留） */
  jobId: string
  /** 第三方收录页 URL（摘要记录为空串） */
  pageUrl: string
  pageTitle: string
  /** 页内含目标资源 ID 的盘链 */
  matchedUrl: string
  /** 本批候选码与验证结论 */
  candidates: Array<{ code: string; ok: boolean; message: string }>
  /** recovered / verify-failed / no-index-page / index-no-code */
  outcome: string
  checkedAt: string
}

/** 影视元数据来源（tmdb=TMDB；anilist=AniList 动漫；bangumi=Bangumi 条目，需反代；game=RAWG 游戏；custom=管理员自定义填写；历史数据缺省视为 tmdb） */
export type TmdbMetaSource = 'tmdb' | 'anilist' | 'bangumi' | 'game' | 'custom'

/**
 * share.tmdbMeta 列存储结构（2026-09-03 TMDB 标题富化；2026-09-09 多来源改造）
 * notFound = true 表示查过但无结果，落库防止反复空查；超过 notFoundRetryDays 可重试
 */
export interface TmdbMetaColumn {
  /** 外部平台 ID：source=tmdb 为 TMDB id，source=bangumi 为条目 id（notFound 时为 0）；source=custom 为绑定时生成的唯一伪 ID（时间戳，保证作品聚合独立成组） */
  tmdbId: number
  /** 元数据来源，缺省视为 tmdb */
  source?: TmdbMetaSource
  /** movie | tv | game（game = RAWG 游戏来源） */
  mediaType: 'movie' | 'tv' | 'game'
  /** 中文标题（zh-CN / Bangumi name_cn） */
  title: string
  originalTitle: string | null
  /** 上映/首播日期 YYYY-MM-DD */
  releaseDate: string | null
  /** 年份（releaseDate 前 4 位，冗余存便于列表展示） */
  year: number | null
  /** 海报：TMDB 为相对路径（前端走代理拼接），其他平台为完整 URL（tmdbImageUrl 对 http 开头原样透传） */
  posterPath: string | null
  /** 背景图相对路径（w780） */
  backdropPath: string | null
  /** 简介（zh-CN / Bangumi summary） */
  overview: string
  /** 评分 0-10（TMDB vote_average / Bangumi rating.score） */
  voteAverage: number | null
  /** 类型名数组，如 ['科幻','冒险'] */
  genres: string[]
  /** 查询无结果标记（此时仅 retrievedAt 有意义） */
  notFound?: boolean
  /** 是否手动匹配（冗余标记，便于前端判断绑定来源） */
  manualMatched?: boolean
  /** 拉取时间 ISO 字符串 */
  retrievedAt: string
}

@Table({
  tableName: 'share',
  paranoid: true,
  timestamps: true,
  indexes: [
    { fields: ['userId'], name: 'idx_share_userId' },
    { fields: ['categoryId'], name: 'idx_share_categoryId' },
    { fields: ['platform'], name: 'idx_share_platform' },
    { fields: ['status', 'createdAt'], name: 'idx_share_status_createdAt' },
    { fields: ['title'], name: 'idx_share_title' },
    { fields: ['urlHash'], name: 'uk_share_urlHash', unique: true },
    { fields: ['sourceType', 'taskId'], name: 'idx_share_sourceType_taskId' }
  ]
})
export default class Share extends Model<ShareAttributes> implements ShareAttributes {
  @PrimaryKey
  @Column({
    type: DataType.CHAR(32),
    primaryKey: true,
    allowNull: false,
    defaultValue: () => uuidv4().replace(/-/g, '')
  })
  declare id: string

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare userId: string

  @Column({ type: DataType.STRING(200), allowNull: false })
  declare title: string

  @Column({ type: DataType.STRING(1000), allowNull: false })
  declare url: string

  /** SHA-256(url) 十六进制，用于应用层查重去重。详见 ENG-002。 */
  @Column({ type: DataType.CHAR(64), allowNull: false, defaultValue: '' })
  declare urlHash: string

  /** 平台枚举：ALIYUN / QUARK / BAIDU / PAN_115 / LANZOU / PAN_123 / ONEDRIVE / GOOGLE / OTHER */
  @Column({ type: DataType.STRING(30), allowNull: false })
  declare platform: string

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare categoryId: string

  @Column({ type: DataType.STRING(50), allowNull: true })
  declare extractCode: string | null

  /** 0=上架 / 1=已下架 / 2=已删除 */
  @Column({ type: DataType.TINYINT, allowNull: false, defaultValue: 0 })
  declare status: number

  /** 链接健康状态：0=未检测 / 1=有效 / 2=失效 / 3=检测异常（网络/风控）。与运营状态 status 正交 */
  @Column({ type: DataType.TINYINT, allowNull: false, defaultValue: 0 })
  declare linkStatus: number

  /** 最后一次复检时间（含检测异常的尝试，每次检测都刷新） */
  @Column({ type: DataType.DATE, allowNull: true })
  declare linkCheckedAt: Date | null

  /** 最近一次检测的判定依据原文，用于排查误判 */
  @Column({ type: DataType.STRING(255), allowNull: true })
  declare linkCheckReason: string | null

  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 })
  declare viewCount: number

  /** 来源类型：'manual' = 用户手动发布, 'crawl' = 网盘爬取 */
  @Column({ type: DataType.STRING(20), allowNull: false, defaultValue: 'manual' })
  declare sourceType: string

  /** 关联的爬取任务 ID（仅 sourceType='crawl' 时有值） */
  @Column({ type: DataType.CHAR(32), allowNull: true })
  declare taskId: string | null

  /** 搜索关键词（仅 crawl 来源有值） */
  @Column({ type: DataType.STRING(500), allowNull: true })
  declare searchQuery: string | null

  /** 链接来源标记：search_url = 搜索结果URL, search_text = 搜索结果文本 */
  @Column({ type: DataType.STRING(50), allowNull: true })
  declare source: string | null

  /** 网盘分享内容文件树（JSON，探测产物，见 FileTreeColumn） */
  @Column({ type: DataType.JSON, allowNull: true })
  declare fileTree: FileTreeColumn | null

  /** TMDB 影视元数据（JSON，标题富化产物，见 TmdbMetaColumn） */
  @Column({ type: DataType.JSON, allowNull: true })
  declare tmdbMeta: TmdbMetaColumn | null

  /** 提取码找回命中页沉淀（JSON，找回任务旁路产物，见 RecoveryPageRecord） */
  @Column({ type: DataType.JSON, allowNull: true })
  declare recoveryPages: RecoveryPageRecord[] | null

  /** 是否手动匹配 TMDB（手动绑定后为 true，自动匹配逻辑跳过） */
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare manualMatch: boolean

  /**
   * AI 审查状态（.temp/share-ai-review 本地脚本写入，2026-09-14）：
   * passed=通过 / offline_illegal=违法下架 / unbound=误匹配待重绑 / suspicious=待人工 / failed=审查失败
   * ⚠️ 必须在模型中定义：sync({alter:true}) 会删除模型外自建的列（2026-09-14 实锤：脚本 queryInterface
   * 自建列在容器重启后被 sync 删除，审查数据全失）
   */
  @Column({ type: DataType.STRING(32), allowNull: true })
  declare aiReviewStatus: string | null

  /** AI 审查结果（JSON）：三项结论 + 置信度 + 证据链 + works 作品清单（完整 TMDB 元数据） */
  @Column({ type: DataType.JSON, allowNull: true })
  declare aiReviewResult: Record<string, any> | null

  /** AI 审查时间 */
  @Column({ type: DataType.DATE, allowNull: true })
  declare aiReviewedAt: Date | null

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null
}