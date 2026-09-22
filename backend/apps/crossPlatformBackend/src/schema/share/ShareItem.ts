/**
 * ShareItem model - 资源内容条目表（item 化模型核心表）
 *
 * 需求：.docs/09-22/资源item化模型重构需求实现文档.md §5.1
 * 一行 = 某网盘资源内识别出的一个内容条目（蜘蛛侠1 / 绝命毒师第2季 / 某本书 / 某个游戏）。
 * 关联粒度：item 多对一 → share（item.shareId 直连，不再经 map 边表绕三级）；
 * 同一部片在 N 个资源 = N 行 item（跨资源不去重，资源内按唯一键去重）。
 *
 * 与旧体系的关系（决策点见文档 §9）：
 * - externalId VARCHAR + externalSource 取代「伪 ID 塞 share_film.tmdbId」的 hack
 * - share_film / share_film_map 停写下线（数据保留）；share_series 数据完整保留
 * - evidence.paths[] 持久化文件树证据路径，支撑详情页内容清单逐行挂接
 */
import { Table, Column, DataType, Model, PrimaryKey, Index } from 'sequelize-typescript'
import { v4 as uuidv4 } from 'uuid'

/** 内容条目类型（对齐 ShareFilm.FilmMediaType 九枚举） */
export type ItemKind = 'movie' | 'tv' | 'game' | 'book' | 'comic' | 'software' | 'course' | 'music' | 'other'

/** 外部元数据来源（externalSource 取值） */
export type ItemExternalSource = 'tmdb' | 'rawg' | 'googlebooks' | 'anilist' | 'bangumi' | 'custom' | 'none'

/** 刮削/校验状态（matchStatus 取值） */
export type ItemMatchStatus = 'pending' | 'matched' | 'verified' | 'notFound'

/** 文件树证据（识别依据；paths 为资源内相对路径集合） */
export interface ItemEvidence {
  paths: string[]
  sizeHint?: string
}

export interface ShareItemAttributes {
  id: string
  /** 归属资源 share.id（多对一） */
  shareId: string
  /** 条目名（清洗后，如「蜘蛛侠1」「绝命毒师 第2季」） */
  title: string
  kind: ItemKind
  /** tv 季号；0=无季概念（movie/game/book 等） */
  seasonNumber: number
  externalSource: ItemExternalSource
  /** tmdbId / RAWG id / googlebooks volumeId 等，字符串统一承载 */
  externalId: string
  /** pending=未刮削 matched=接口命中 verified=已有信息经校验复用 notFound=未找到 */
  matchStatus: ItemMatchStatus
  /** 刮削/校验置信度 0~1 */
  matchConfidence: number | null
  verifiedAt: Date | null
  originalTitle: string | null
  year: number | null
  releaseDate: string | null
  posterPath: string | null
  overview: string | null
  voteAverage: number | null
  genres: string[] | null
  /** 领域差异元数据（作者/出版社/卷数/sizeHint 等） */
  extraMeta: Record<string, unknown> | null
  evidence: ItemEvidence | null
  /** 识别环节置信度（LLM/agent 产出 0~1） */
  contentConfidence: number | null
  /** 0=正常 1=隐藏（垃圾条目） */
  status: number
  createdAt: Date
  updatedAt: Date
}

@Table({
  tableName: 'share_item',
  timestamps: true,
  updatedAt: true,
  paranoid: false,
  indexes: [
    // 资源内去重键（D2：同名同类同季合并为一条 item）——唯一索引必须表级定义（§17.13 教训）
    { fields: ['shareId', 'title', 'kind', 'seasonNumber'], name: 'uk_share_item_in_share', unique: true },
    { fields: ['externalSource', 'externalId'], name: 'idx_share_item_external' },
    { fields: ['kind'], name: 'idx_share_item_kind' },
    { fields: ['status'], name: 'idx_share_item_status' }
  ]
})
export default class ShareItem extends Model<ShareItemAttributes> implements ShareItemAttributes {
  @PrimaryKey
  @Column({
    type: DataType.CHAR(32),
    primaryKey: true,
    allowNull: false,
    defaultValue: () => uuidv4().replace(/-/g, '')
  })
  declare id: string

  @Index({ name: 'uk_share_item_in_share' })
  @Column({ type: DataType.CHAR(32), allowNull: false, comment: '归属资源 share.id（多对一）' })
  declare shareId: string

  @Index({ name: 'uk_share_item_in_share' })
  @Column({ type: DataType.STRING(200), allowNull: false, comment: '条目名（清洗后）' })
  declare title: string

  @Index({ name: 'uk_share_item_in_share' })
  @Column({ type: DataType.STRING(10), allowNull: false, defaultValue: 'other' })
  declare kind: ItemKind

  @Index({ name: 'uk_share_item_in_share' })
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0, comment: 'tv 季号；0=无季概念' })
  declare seasonNumber: number

  @Index({ name: 'idx_share_item_external' })
  @Column({ type: DataType.STRING(20), allowNull: false, defaultValue: 'none' })
  declare externalSource: ItemExternalSource

  @Index({ name: 'idx_share_item_external' })
  @Column({ type: DataType.STRING(64), allowNull: false, defaultValue: '', comment: 'tmdbId/RAWG id/volumeId 等' })
  declare externalId: string

  @Column({ type: DataType.STRING(20), allowNull: false, defaultValue: 'pending' })
  declare matchStatus: ItemMatchStatus

  @Column({ type: DataType.DOUBLE, allowNull: true, comment: '刮削/校验置信度 0~1' })
  declare matchConfidence: number | null

  @Column({ type: DataType.DATE, allowNull: true })
  declare verifiedAt: Date | null

  @Column({ type: DataType.STRING(200), allowNull: true })
  declare originalTitle: string | null

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare year: number | null

  @Column({ type: DataType.STRING(10), allowNull: true, comment: '上映/首播/发行日期 YYYY-MM-DD' })
  declare releaseDate: string | null

  @Column({ type: DataType.STRING(500), allowNull: true })
  declare posterPath: string | null

  @Column({ type: DataType.TEXT, allowNull: true })
  declare overview: string | null

  @Column({ type: DataType.DOUBLE, allowNull: true })
  declare voteAverage: number | null

  @Column({ type: DataType.JSON, allowNull: true })
  declare genres: string[] | null

  @Column({ type: DataType.JSON, allowNull: true, comment: '作者/出版社/卷数/sizeHint 等领域差异' })
  declare extraMeta: Record<string, unknown> | null

  @Column({ type: DataType.JSON, allowNull: true, comment: '{paths[], sizeHint?} 文件树证据' })
  declare evidence: ItemEvidence | null

  @Column({ type: DataType.DOUBLE, allowNull: true, comment: '识别置信度 0~1' })
  declare contentConfidence: number | null

  @Index({ name: 'idx_share_item_status' })
  @Column({ type: DataType.TINYINT, allowNull: false, defaultValue: 0, comment: '0=正常 1=隐藏' })
  declare status: number

  declare createdAt: Date
  declare updatedAt: Date
}
