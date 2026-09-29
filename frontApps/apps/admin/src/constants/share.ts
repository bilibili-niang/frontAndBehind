import type { StatusTagConfig } from './types'

/**
 * 分享域弹窗宽度常量（useModal width 引用，避免字面量散落各处）
 */
export const SHARE_MODAL_WIDTH = {
  /** 资源详情（海报 + 信息 + 资源树） */
  DETAIL: 920,
  /** 手动匹配影视信息（TMDB 结果列表 + 自定义表单） */
  TMDB_MANUAL_MATCH: 860,
  /** 下架等单一确认类小弹窗 */
  CONFIRM: 420,
  /** 条目编辑（两列表单网格） */
  ITEM_EDIT: 680,
  /** 条目成员资源（边列表表格） */
  ITEM_EDGES: 860
} as const

/** 元数据来源标签（与后端 TmdbMetaSource 值一一对应；审查报告前端 B1 单一来源） */
export const TMDB_SOURCE_LABEL: Record<string, string> = {
  tmdb: 'TMDB',
  anilist: 'AniList',
  bangumi: 'Bangumi',
  game: 'RAWG',
  googlebooks: 'Google Books',
  custom: '自定义',
}

export const SHARE_STATUS = {
  ONLINE: 0,
  OFFLINE: 1,
  DELETED: 2
} as const

/**
 * 提码找回后端支持的平台（与 passcodeRecovery.ts 的 RecoveryPlatform 保持一致；
 * 其余平台免码或无实证手段，不进找回范围，缺码提示文案也不同）
 */
export const PASSCODE_RECOVERY_PLATFORMS: readonly string[] = ['BAIDU', 'QUARK']

import { LINK_STATUS } from '@pkg/config'
export { LINK_STATUS }

export const SHARE_SOURCE_TYPE = {
  MANUAL: 'manual',
  CRAWL: 'crawl',
  IMPORT: 'import'
} as const

/** 平台名称映射(单一来源在 @pkg/config,前端 B2/B6 收敛,此处 re-export 维持既有导入路径) */
import { PLATFORM_LABELS } from '@pkg/config'
export { PLATFORM_LABELS }

/** 平台筛选选项（Select 组件用） */
export const PLATFORM_OPTIONS = [
  { value: '', label: '全部平台' },
  ...Object.entries(PLATFORM_LABELS).map(([value, label]) => ({ value, label })),
]

/** C 端：链接状态文案 */
export const LINK_STATUS_LABEL: Record<number, string> = {
  [LINK_STATUS.UNCHECKED]: '待检测',
  [LINK_STATUS.VALID]: '有效',
  [LINK_STATUS.INVALID]: '已失效',
  [LINK_STATUS.ERROR]: '异常',
}

/**
 * 管理端：资源状态标签（带颜色）。
 * ⚠️ 不含 DELETED(2)——删除态走 deletedAt 维度（软删行 status 保持删除前的值，库里恒无 status=2 行），
 * status=2 是软删落地前的死枚举（0929 实测筛选恒空），软删行由列表按 record.deletedAt 渲染「已删除」徽章
 */
export const SHARE_STATUS_TAG_LABEL: StatusTagConfig = {
  [SHARE_STATUS.ONLINE]: { label: '上架', color: 'green' },
  [SHARE_STATUS.OFFLINE]: { label: '已下架', color: 'orange' },
}

/** 管理端：链接状态标签（带颜色） */
export const LINK_STATUS_TAG_LABEL: StatusTagConfig = {
  [LINK_STATUS.UNCHECKED]: { label: '待检测', color: 'default' },
  [LINK_STATUS.VALID]: { label: '有效', color: 'green' },
  [LINK_STATUS.INVALID]: { label: '已失效', color: 'red' },
  [LINK_STATUS.ERROR]: { label: '异常', color: 'orange' },
}

/** 管理端：来源类型标签（带颜色） */
export const SOURCE_TYPE_TAG_LABEL: StatusTagConfig = {
  manual: { label: '手动', color: 'blue' },
  crawl: { label: '爬取', color: 'purple' },
  import: { label: '导入', color: 'geekblue' },
}

/**
 * 管理端：平台标签（带颜色）。色相与 C 端 resource-card 的平台主题色分组一致：
 * 蓝系（阿里/OneDrive/GDrive）、橙系（夸克/115）、红系（百度/蓝奏）、绿系（123）
 */
export const PLATFORM_TAG_LABEL: StatusTagConfig = {
  ALIYUN: { label: PLATFORM_LABELS.ALIYUN, color: 'geekblue' },
  ONEDRIVE: { label: PLATFORM_LABELS.ONEDRIVE, color: 'blue' },
  GOOGLE: { label: PLATFORM_LABELS.GOOGLE, color: 'cyan' },
  QUARK: { label: PLATFORM_LABELS.QUARK, color: 'orange' },
  PAN_115: { label: PLATFORM_LABELS.PAN_115, color: 'gold' },
  BAIDU: { label: PLATFORM_LABELS.BAIDU, color: 'volcano' },
  LANZOU: { label: PLATFORM_LABELS.LANZOU, color: 'red' },
  PAN_123: { label: PLATFORM_LABELS.PAN_123, color: 'lime' },
  TIANYI: { label: PLATFORM_LABELS.TIANYI, color: 'cyan' },
  CMCC: { label: PLATFORM_LABELS.CMCC, color: 'blue' },
  MAGNET: { label: PLATFORM_LABELS.MAGNET, color: 'magenta' },
  OTHER: { label: PLATFORM_LABELS.OTHER, color: 'default' },
}

// ========== 管理端筛选项（从标签映射派生，保证文案与覆盖面单一来源） ==========

const toOptions = (config: StatusTagConfig, numeric = false) =>
  Object.entries(config).map(([value, { label }]) => ({
    value: numeric ? Number(value) : value,
    label
  }))

/** 平台筛选选项 */
export const PLATFORM_TAG_OPTIONS = toOptions(PLATFORM_TAG_LABEL)

/** 资源状态筛选选项 */
export const SHARE_STATUS_TAG_OPTIONS = toOptions(SHARE_STATUS_TAG_LABEL, true)

/** 删除状态筛选选项（deletedAt 维度，value 与后端 deleted 参数的 'true'/'false' 字符串对齐；清除=不过滤） */
export const SHARE_DELETED_TAG_OPTIONS = [
  { value: 'false', label: '未删除' },
  { value: 'true', label: '已删除' },
]

/** 链接状态筛选选项 */
export const LINK_STATUS_TAG_OPTIONS = toOptions(LINK_STATUS_TAG_LABEL, true)

/** 来源类型筛选选项（含"全部"） */
export const SOURCE_TYPE_TAG_OPTIONS = [
  { value: 'all', label: '全部' },
  ...toOptions(SOURCE_TYPE_TAG_LABEL)
]

/** 0922 T6.3：AI 审查状态（CodeReview 状态机四态 + AiReviewService 流程态 + 未审查） */
export const AI_REVIEW_STATUS_TAG_LABEL: Record<string, { label: string; color: string }> = {
  passed: { label: '通过', color: 'green' },
  unbound: { label: '误匹配', color: 'orange' },
  suspicious: { label: '待人工', color: 'gold' },
  offline_illegal: { label: '违规下架', color: 'red' },
  failed: { label: '审查失败', color: 'volcano' },
  content_blocked: { label: '内容屏蔽', color: 'magenta' },
  deleted_invalid: { label: '已删无效', color: 'default' },
  no_tree: { label: '无文件树', color: 'blue' }
}

/** AI 审查状态筛选选项（含"全部"与"未审查"——未审查对应后端 __none__ 即 NULL） */
export const AI_REVIEW_STATUS_TAG_OPTIONS = [
  { value: '', label: '全部' },
  { value: '__none__', label: '未审查' },
  ...toOptions(AI_REVIEW_STATUS_TAG_LABEL)
]

/** R5 分类筛选：TMDB 类型选项（与后端 TMDB_GENRE_WHITELIST 白名单同源子集） */
export const TMDB_GENRE_OPTIONS = [
  { value: '', label: '全部类型' },
  { value: '科幻', label: '科幻' },
  { value: '动作', label: '动作' },
  { value: '喜剧', label: '喜剧' },
  { value: '剧情', label: '剧情' },
  { value: '悬疑', label: '悬疑' },
  { value: '惊悚', label: '惊悚' },
  { value: '恐怖', label: '恐怖' },
  { value: '犯罪', label: '犯罪' },
  { value: '爱情', label: '爱情' },
  { value: '动画', label: '动画' },
  { value: '奇幻', label: '奇幻' },
  { value: '冒险', label: '冒险' },
  { value: '战争', label: '战争' },
  { value: '纪录', label: '纪录' },
]

/** R5 年代区间选项（映射 yearFrom/yearTo） */
export const YEAR_RANGE_OPTIONS = [
  { value: '', label: '全部年份' },
  { value: '2024-', label: '2024 至今' },
  { value: '2020-2023', label: '2020 - 2023' },
  { value: '2010-2019', label: '2010 - 2019' },
  { value: '-2009', label: '2010 之前' },
]

// ========== 侵权投诉（share_report） ==========

export const REPORT_STATUS_LABEL: Record<number, string> = {
  0: '待处理',
  1: '已处理',
  2: '已忽略'
}

export const REPORT_STATUS_TAG_CONFIG: Record<number, { label: string; color: string }> = {
  0: { label: '待处理', color: 'warning' },
  1: { label: '已处理', color: 'success' },
  2: { label: '已忽略', color: 'default' }
}

/** 投诉处理状态筛选选项 */
export const REPORT_STATUS_TAG_OPTIONS = [
  { value: 'all', label: '全部' },
  ...toOptions(REPORT_STATUS_LABEL, true)
]

// ========== 条目管理（share_item 内容条目，后台管理） ==========

/** 条目状态（share_item.status）：0 = 显示 / 1 = 隐藏（C 端不可见） */
export const ITEM_STATUS = {
  SHOW: 0,
  HIDDEN: 1
} as const

/** 管理端：条目状态标签（带颜色） */
export const ITEM_STATUS_TAG_LABEL: StatusTagConfig = {
  [ITEM_STATUS.SHOW]: { label: '显示', color: 'green' },
  [ITEM_STATUS.HIDDEN]: { label: '隐藏', color: 'orange' }
}

/** 条目状态筛选选项 */
export const ITEM_STATUS_TAG_OPTIONS = toOptions(ITEM_STATUS_TAG_LABEL, true)

/** 管理端：条目匹配状态标签（share_item.matchStatus） */
export const ITEM_MATCH_STATUS_TAG_LABEL: StatusTagConfig = {
  pending: { label: '待匹配', color: 'default' },
  matched: { label: '已匹配', color: 'green' },
  verified: { label: '已校验', color: 'geekblue' },
  notFound: { label: '未找到', color: 'red' }
}

/** 匹配状态筛选选项 */
export const ITEM_MATCH_STATUS_TAG_OPTIONS = toOptions(ITEM_MATCH_STATUS_TAG_LABEL)

/** 管理端：条目内容类型标签（share_item.kind，与 AI 审查/AI 清洗的 kind 枚举一致） */
export const KIND_TAG_LABEL: StatusTagConfig = {
  movie: { label: '电影', color: 'geekblue' },
  tv: { label: '剧集', color: 'blue' },
  game: { label: '游戏', color: 'purple' },
  book: { label: '书籍', color: 'cyan' },
  comic: { label: '漫画', color: 'magenta' },
  software: { label: '软件', color: 'gold' },
  course: { label: '课程', color: 'orange' },
  music: { label: '音乐', color: 'lime' },
  other: { label: '其他', color: 'default' }
}

/** 内容类型筛选/表单选项 */
export const KIND_TAG_OPTIONS = toOptions(KIND_TAG_LABEL)

/** 管理端：条目外部来源标签（文案复用 TMDB_SOURCE_LABEL，追加 none = 无来源/标题键条目） */
export const ITEM_EXTERNAL_SOURCE_TAG_LABEL: StatusTagConfig = {
  tmdb: { label: TMDB_SOURCE_LABEL.tmdb, color: 'blue' },
  anilist: { label: TMDB_SOURCE_LABEL.anilist, color: 'geekblue' },
  bangumi: { label: TMDB_SOURCE_LABEL.bangumi, color: 'purple' },
  game: { label: TMDB_SOURCE_LABEL.game, color: 'green' },
  googlebooks: { label: TMDB_SOURCE_LABEL.googlebooks, color: 'cyan' },
  custom: { label: TMDB_SOURCE_LABEL.custom, color: 'gold' },
  none: { label: '无', color: 'default' }
}

/** 外部来源筛选/表单选项 */
export const ITEM_EXTERNAL_SOURCE_TAG_OPTIONS = toOptions(ITEM_EXTERNAL_SOURCE_TAG_LABEL)
