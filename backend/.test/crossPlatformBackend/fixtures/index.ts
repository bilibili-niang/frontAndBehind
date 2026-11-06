/**
 * 测试数据工厂（方案 §2 表格第 6 行 / §3 fixtures/index.ts）
 *
 * 契约：
 *   - 默认值唯一化：每字段默认值带 t14d_ 前缀 + 随机后缀，互不冲突、可重复调用、无顺序依赖；
 *     （roles 表有 name 唯一索引、user 场景常按 userName 查——唯一默认值避免跨用例互踩）
 *   - 参数覆盖：overrides 深度合并仅一层（工厂字段均为平铺属性）；
 *   - 类型对齐 src/schema 对应模型（import type 编译期擦除，不触发模型加载副作用）；
 *   - 所有默认值均带 t14d_ 测试数据前缀（§4 约定），与 cleanupByPrefix 清理策略对齐。
 */

/** 唯一后缀生成器：时间戳36进制 + 自增 + 随机段，保证同进程内唯一 */
let seqCounter = 0
const uid = (): string =>
  `${Date.now().toString(36)}${(seqCounter++).toString(36)}${Math.random().toString(36).slice(2, 8)}`

// ---------------------------------------------------------------------------
// User（src/schema/user/index.ts，表 user，paranoid 软删，githubId 唯一索引）
// ---------------------------------------------------------------------------
import type User from '../../../apps/crossPlatformBackend/src/schema/user'

export interface UserData {
  userName: string
  password: string
  roleId: string | number
  isAdmin: boolean
  status: number
  avatar?: string
  githubId?: number | null
  githubLogin?: string | null
}

export function buildUserData(overrides: Partial<UserData> = {}): UserData {
  return {
    userName: `${'t14d_u'}_${uid()}`,
    password: '123456',
    roleId: 1,
    isAdmin: false,
    status: 1,
    ...overrides
  }
}

/** User 模型创建属性别名（供集成用例 Model.create(buildUserData()) 直接使用） */
export type UserCreateAttrs = Partial<User> & UserData

// ---------------------------------------------------------------------------
// Role（src/schema/role/index.ts，表 roles，name 唯一索引 roles_name_unique）
// ---------------------------------------------------------------------------
import type Role from '../../../apps/crossPlatformBackend/src/schema/role'

export interface RoleData {
  name: string
  displayName: string
  description?: string
  status?: number
  isDefault?: boolean
  dataScope?: number
}

export function buildRoleData(overrides: Partial<RoleData> = {}): RoleData {
  const suffix = uid()
  return {
    name: `t14d_role_${suffix}`,
    displayName: `测试角色_${suffix}`,
    description: 'fixtures 自动生成测试角色',
    status: 1,
    isDefault: false,
    dataScope: 1,
    ...overrides
  }
}

export type RoleCreateAttrs = Partial<Role> & RoleData

// ---------------------------------------------------------------------------
// Navigation（src/schema/navigation/index.ts，表 navigation，paranoid 软删）
// ---------------------------------------------------------------------------
import type Navigation from '../../../apps/crossPlatformBackend/src/schema/navigation'

export interface NavigationData {
  name: string
  scene: string
  status?: number
  editUser?: string
  config?: string | object
  description?: string
}

export function buildNavigationData(overrides: Partial<NavigationData> = {}): NavigationData {
  const suffix = uid()
  return {
    name: `t14d_nav_${suffix}`,
    // scene 默认也唯一化：findActiveByScene 按 scene 取激活行，唯一 scene 避免跨用例互踩
    scene: `t14d_scene_${suffix}`,
    status: 1,
    editUser: 'test-fixture',
    config: JSON.stringify({ tabBar: [{ key: 'home', text: '首页' }] }),
    description: 'fixtures 自动生成测试导航',
    ...overrides
  }
}

export type NavigationCreateAttrs = Partial<Navigation> & NavigationData

// ============================================================================
// Wave2 repo 代理追加工厂（2026-11-06）：只在本行以下追加，不改上方已有内容。
// 各模型字段对齐 src/schema；唯一索引列（configKey/url/urlHash/keywordHash 等）默认值全部唯一化，
// 回滚式隔离下重复执行零冲突。工厂返回平面对象（BaseRepository.create(data:any) 直接可吞）。
// ============================================================================

// ---------------------------------------------------------------------------
// CronConfig（src/schema/cron/CronConfig.ts，表 cron_config，configKey 唯一索引）
// ---------------------------------------------------------------------------
export interface CronConfigData {
  configKey: string
  configValue: string | null
  description?: string | null
}

export function buildCronConfigData(overrides: Partial<CronConfigData> = {}): CronConfigData {
  return {
    configKey: `t14d_cfg_${uid()}`,
    configValue: JSON.stringify({ enabled: true, threshold: 10 }),
    description: 'fixtures 测试配置',
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// CronJob（src/schema/cron/CronJob.ts，表 cron_job，paranoid 软删，type+name seed 判重键）
// ---------------------------------------------------------------------------
export interface CronJobData {
  name: string
  type: string
  description?: string | null
  schedule?: string | null
  scheduleType?: string
  intervalValue?: number | null
  intervalUnit?: string | null
  enabled?: boolean
  status?: string
  lastRunAt?: Date | null
  lastRunStatus?: string | null
  lastRunMessage?: string | null
  nextRunAt?: Date | null
  runCount?: number
  successCount?: number
  failCount?: number
}

export function buildCronJobData(overrides: Partial<CronJobData> = {}): CronJobData {
  return {
    name: `t14d_job_${uid()}`,
    type: `t14d_type_${uid()}`,
    description: 'fixtures 测试任务',
    schedule: null,
    scheduleType: 'cron',
    enabled: true,
    status: 'idle',
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// CronLog（src/schema/cron/CronLog.ts，表 cron_log，timestamps:false，createdAt 有 DB default）
// ---------------------------------------------------------------------------
export interface CronLogData {
  jobId: string
  jobName?: string | null
  jobType?: string | null
  triggerType?: string | null
  status?: string | null
  message?: string | null
  errorMessage?: string | null
  result?: Record<string, unknown> | null
  duration?: number | null
  startedAt?: Date | null
  finishedAt?: Date | null
  createdAt?: Date
}

export function buildCronLogData(overrides: Partial<CronLogData> = {}): CronLogData {
  return {
    jobId: `t14d_j_${uid()}`.replace(/-/g, '').slice(0, 32),
    triggerType: 'scheduled',
    status: 'success',
    duration: 100,
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// AppLog（src/schema/log/AppLog.ts，表 app_log，timestamps:false）
// ---------------------------------------------------------------------------
export interface AppLogData {
  level: string
  category: string
  message: string
  context?: Record<string, unknown> | null
  createdAt?: Date
}

export function buildAppLogData(overrides: Partial<AppLogData> = {}): AppLogData {
  return {
    level: 'info',
    // category 列 STRING(20)：t14d(4)+uid(15)=19 字符，恰好上限内
    category: `t14d${uid()}`,
    message: 'fixtures 测试日志',
    context: null,
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// AuthWeapp（src/schema/authWeapp/index.ts，表 auth_weapp，paranoid；openId 业务唯一）
// ---------------------------------------------------------------------------
export interface AuthWeappData {
  openId: string
  sessionKey?: string | null
  unionId?: string | null
  userId?: string | null
  phoneNumber?: string | null
}

export function buildAuthWeappData(overrides: Partial<AuthWeappData> = {}): AuthWeappData {
  return {
    openId: `t14d_open_${uid()}`,
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// CustomPage（src/schema/customPage/index.ts，表 custom_page，paranoid）
// ---------------------------------------------------------------------------
export interface CustomPageData {
  name: string
  scene: string
  description?: string | null
  editUser?: string | null
  decorate?: string | null
  version?: number | null
}

export function buildCustomPageData(overrides: Partial<CustomPageData> = {}): CustomPageData {
  return {
    name: `t14d_cp_${uid()}`,
    scene: `t14d_scene_${uid()}`,
    description: 'fixtures 测试自定义页',
    decorate: null,
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// SystemPage（src/schema/systemPage/index.ts，表 system_page，paranoid；isDeleted/isProtected 默认 0）
// ---------------------------------------------------------------------------
export interface SystemPageData {
  name: string
  scene: string
  key?: string | null
  title?: string | null
  decorate?: string | null
  version?: string | null
  isDeleted?: number
  isProtected?: number
  editUser?: string | null
}

export function buildSystemPageData(overrides: Partial<SystemPageData> = {}): SystemPageData {
  return {
    name: `t14d_sp_${uid()}`,
    scene: `t14d_scene_${uid()}`,
    key: `t14d_key_${uid()}`,
    isDeleted: 0,
    isProtected: 0,
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// Keyword（src/schema/panCrawl/Keyword.ts，表 pan_crawl_keyword，paranoid；
// keywordHash 为 findOrCreate 判重键——工厂直写场景给唯一假 hash，findOrCreate 场景不用工厂）
// ---------------------------------------------------------------------------
export interface KeywordData {
  keyword: string
  normalizedKeyword: string
  keywordHash: string
  source: string
  sourceDetail?: string | null
  status?: string
  lastUsedAt?: Date | null
  lastTaskId?: string | null
  usedCount?: number
  searchCount?: number
  successCount?: number
  linkCount?: number
  importCount?: number
}

export function buildKeywordData(overrides: Partial<KeywordData> = {}): KeywordData {
  const keyword = `t14d kw ${uid()}`
  return {
    keyword,
    normalizedKeyword: keyword.replace(/\s+/g, '').toLowerCase(),
    keywordHash: `t14d_hash_${uid()}`,
    source: 'manual',
    status: 'active',
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// PanCrawlTask（src/schema/panCrawl/PanCrawlTask.ts，表 pan_crawl_task，paranoid；createdBy CHAR(32) 必填）
// ---------------------------------------------------------------------------
export interface PanCrawlTaskData {
  mode: string
  status?: string
  keywords?: string | null
  keywordSources?: string | null
  totalKeywords?: number
  processedKeywords?: number
  successCount?: number
  failCount?: number
  panLinkCount?: number
  extractedCount?: number
  importedCount?: number
  duplicateCount?: number
  errorMessage?: string | null
  createdBy: string
  finishedAt?: Date | null
}

export function buildPanCrawlTaskData(overrides: Partial<PanCrawlTaskData> = {}): PanCrawlTaskData {
  return {
    mode: 'auto',
    status: 'pending',
    keywords: null,
    createdBy: `t14d_${uid()}`.replace(/-/g, '').slice(0, 32),
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// Resume（src/schema/resume/index.ts，表 resume，paranoid；userId 必填 STRING）
// ---------------------------------------------------------------------------
export interface ResumeData {
  userId: string
  title?: string | null
  data?: string | null
  img?: string | null
  isPublic?: number
}

export function buildResumeData(overrides: Partial<ResumeData> = {}): ResumeData {
  return {
    userId: `t14d_user_${uid()}`,
    title: `t14d 简历_${uid()}`,
    isPublic: 0,
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// SeoPushLog（src/schema/SeoPushLog/index.ts，表 seo_push_log，BIGINT 自增 id，ENUM 列）
// ---------------------------------------------------------------------------
export interface SeoPushLogData {
  triggerType: 'cron' | 'manual' | 'content_change'
  engine: 'bing' | 'indexnow' | 'yandex' | 'google_sitemap'
  urlCount?: number
  successCount?: number
  failCount?: number
  urlList: string
  errorMsg?: string | null
  durationMs?: number
}

export function buildSeoPushLogData(overrides: Partial<SeoPushLogData> = {}): SeoPushLogData {
  return {
    triggerType: 'cron',
    engine: 'bing',
    urlCount: 1,
    successCount: 1,
    failCount: 0,
    urlList: JSON.stringify([`https://t14d.example.com/${uid()}`]),
    durationMs: 10,
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// SeoUrlList（src/schema/SeoUrlList/index.ts，表 seo_url_list，url 唯一索引）
// ---------------------------------------------------------------------------
export interface SeoUrlData {
  url: string
  type?: 'static' | 'dynamic'
  source?: 'hardcoded' | 'system_page' | 'resume_public' | 'template_public'
  isActive?: number
}

export function buildSeoUrlData(overrides: Partial<SeoUrlData> = {}): SeoUrlData {
  return {
    url: `https://t14d.example.com/page/${uid()}`,
    type: 'static',
    source: 'hardcoded',
    isActive: 1,
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// Share（src/schema/share/Share.ts，表 share，paranoid；urlHash 唯一索引；
// hasTree 为 STORED 生成列——fileTree 传含 tree 键的对象后 DB 自动置 1）
// ---------------------------------------------------------------------------
export interface ShareData {
  userId: string
  title: string
  url: string
  urlHash: string
  platform: string
  extractCode?: string | null
  status?: number
  linkStatus?: number
  viewCount?: number
  sourceType?: string
  fileTree?: Record<string, unknown> | null
  tmdbMeta?: Record<string, unknown> | null
  manualMatch?: boolean
}

export function buildShareData(overrides: Partial<ShareData> = {}): ShareData {
  const suffix = uid()
  return {
    userId: `t14d_${suffix}`.slice(0, 32),
    title: `t14d_share_${suffix}`,
    url: `https://pan.example.com/s/${suffix}`,
    urlHash: `t14dhash${suffix}`,
    platform: 'QUARK',
    extractCode: null,
    status: 0,
    linkStatus: 0,
    viewCount: 0,
    sourceType: 'crawl',
    fileTree: null,
    tmdbMeta: null,
    manualMatch: false,
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// ShareReport（src/schema/share/ShareReport.ts，表 share_report，无软删；reportShareId CHAR(32)）
// ---------------------------------------------------------------------------
export interface ShareReportData {
  reportShareId: string
  reportType?: string
  reason: string
  contact?: string | null
  status?: number
}

export function buildShareReportData(overrides: Partial<ShareReportData> = {}): ShareReportData {
  return {
    reportShareId: `t14d_${uid()}`.slice(0, 32),
    reportType: 'infringement',
    reason: `fixtures 投诉_${uid()}`,
    contact: null,
    status: 0,
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// ShareHealthSnapshot（src/schema/share/ShareHealthSnapshot.ts，表 share_health_snapshot，
// statDate DATEONLY 唯一索引——回滚零残留下固定历史日期安全，默认避开真实当天）
// ---------------------------------------------------------------------------
export interface ShareHealthSnapshotData {
  statDate: string
  metrics: Record<string, unknown>
}

export function buildShareHealthSnapshotData(
  overrides: Partial<ShareHealthSnapshotData> = {}
): ShareHealthSnapshotData {
  return {
    statDate: '2026-06-01',
    metrics: { totalShares: 0, byPlatform: {} },
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// UserMessage（src/schema/user/UserMessage.ts，表 userMessage，无软删；id/userId CHAR(32)）
// ---------------------------------------------------------------------------
export interface UserMessageData {
  userId: string
  type?: string
  level?: 'info' | 'success' | 'warning' | 'error'
  title: string
  content?: string | null
  jobId?: string | null
  status?: number
  readAt?: Date | null
  createdAt?: Date
}

export function buildUserMessageData(overrides: Partial<UserMessageData> = {}): UserMessageData {
  return {
    userId: `t14d_${uid()}`.slice(0, 32),
    type: 'link-check',
    level: 'info',
    title: `t14d 消息_${uid()}`,
    content: null,
    jobId: null,
    status: 0,
    readAt: null,
    ...overrides
  }
}
