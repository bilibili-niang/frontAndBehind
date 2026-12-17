/**
 * GitHub OAuth 回跳/回调地址纯函数（2026-12-03 抽出，2026-12-17 扩展回调域）
 *
 * 两套白名单职责不同，勿混用：
 * - KNOWN_FRONT_ORIGINS（发起域）：校验 front 参数、防 open redirect，决定 callback 302 落到哪个前端页；
 * - KNOWN_CALLBACK_ORIGINS（回调域）：校验 authorize 显式传的 redirect_uri / 配置 callbackBase，
 *   避免出现已废弃的 api.fight4beauty.com（502）或任意外部域（GitHub OAuth 回跳被盗）。
 *
 * front 白名单背景：此前只认 cron_config 的 frontendBase 单一域，生产指旧域 zandian 时，
 * 从 www 发起的 front=www 被拒 → 回调被甩到 zandian（2026-12-03 实测）。根治：白名单 =
 * 已知生产域 ∪ frontendBase origin ∪ 本地开发域；切 frontendBase 只改「无 front 兜底落点」。
 *
 * callback 白名单背景：旧 authorize 不传 redirect_uri，GitHub 用 App 后台登记的旧 api 域回调
 * （502）。改为显式生成 redirect_uri，优先复用发起前端域（www/zandian 均有 /api 代理链路），
 * 本地/未知来源回落配置 callbackBase，再兜底 play 直连域（2026-12-17）。
 */

/** 已知生产前端域（发起域白名单）：与 frontendBase 解耦，新增生产域在此登记。
 *  仍是白名单，不放行任意外部 origin。 */
export const KNOWN_FRONT_ORIGINS: ReadonlySet<string> = new Set([
  'https://www.fight4beauty.com',
  'https://zandian.fight4beauty.com',
])

/** 已知回调域白名单（2026-12-17）：redirect_uri 与 callbackBase 只允许这些生产域。
 *  含 play（生产 API 直连域），不含已废弃的 api 域。 */
export const KNOWN_CALLBACK_ORIGINS: ReadonlySet<string> = new Set([
  'https://www.fight4beauty.com',
  'https://zandian.fight4beauty.com',
  'https://play.fight4beauty.com',
])

/** GitHub 回调后端路径（与 /auth/github/callback 路由一致，经网关 /api 前缀） */
export const GITHUB_CALLBACK_PATH = '/api/auth/github/callback'

/** 兜底回调基址：本地开发/未知来源最终回落到该生产直连域 */
export const DEFAULT_CALLBACK_BASE = 'https://play.fight4beauty.com'

const AUTHORIZE_API = 'https://github.com/login/oauth/authorize'

/** 仅用于白名单校验的最小配置形状（避免 controller 全量配置类型依赖） */
export interface FrontOriginConf {
  frontendBase: string
}

/**
 * 校验 front 并回跳：白名单通过后返回完整 URL（含 pathname）。
 * - 已知生产域 / frontendBase 同源 / 本地 localhost|127.0.0.1 → 放行
 * - 其余（含任意外部 origin、非法 URL）→ undefined（callback 回落 frontendBase）
 * 放行 URL 而非裸 origin：绑定场景要落回发起页（/setting/profile）原地弹提示。
 */
export function resolveFrontOrigin(conf: FrontOriginConf, front?: unknown): string | undefined {
  if (typeof front !== 'string' || !front) return undefined
  try {
    const url = new URL(front)
    const origin = url.origin
    const baseOrigin = conf.frontendBase ? new URL(conf.frontendBase).origin : ''
    if (KNOWN_FRONT_ORIGINS.has(origin) || origin === baseOrigin || url.hostname === 'localhost' || url.hostname === '127.0.0.1') return url.href
  } catch {
    return undefined
  }
  return undefined
}

/** 把候选值规范化为回调域 origin；不在 KNOWN_CALLBACK_ORIGINS 内返回 undefined。
 *  接受完整 URL（如发起页 front 带 pathname），只取 origin。 */
function normalizeCallbackOrigin(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined
  try {
    const origin = new URL(value).origin
    return KNOWN_CALLBACK_ORIGINS.has(origin) ? origin : undefined
  } catch {
    return undefined
  }
}

/** 校验管理端配置的 callbackBase：只允许白名单内的生产回调域，非法返回 undefined。
 *  调用方据此「保留既有配置或回落 play」，不应把非法域写入配置。 */
export function resolveCallbackBase(value: unknown): string | undefined {
  return normalizeCallbackOrigin(value)
}

/** 生成 GitHub 回调地址：合规 origin + 固定回调路径。 */
export function buildRedirectUri(origin: string): string {
  return `${origin.replace(/\/$/, '')}${GITHUB_CALLBACK_PATH}`
}

export interface BuildAuthorizeUrlParams {
  clientId: string
  state: string
  /** 发起前端 origin（已通过 resolveFrontOrigin 校验的 front，可为带 pathname 的完整 URL） */
  front?: string
  /** 管理端配置的回调基址（须经 resolveCallbackBase 校验） */
  callbackBase?: string
}

/**
 * 统一生成 GitHub 授权 URL，显式携带 redirect_uri（根治旧 api 域 502）。
 * redirect_uri 优先级：白名单内发起前端域 > 配置 callbackBase > play 兜底。
 * 用 URLSearchParams 规范化 query 编码（含 redirect_uri 的 : / ? 等字符）。
 */
export function buildAuthorizeUrl(params: BuildAuthorizeUrlParams): string {
  const { clientId, state, front, callbackBase } = params
  const origin =
    normalizeCallbackOrigin(front) ||
    normalizeCallbackOrigin(callbackBase) ||
    DEFAULT_CALLBACK_BASE
  const qs = new URLSearchParams({
    client_id: clientId,
    scope: 'read:user',
    state,
    redirect_uri: buildRedirectUri(origin),
  })
  return `${AUTHORIZE_API}?${qs.toString()}`
}
