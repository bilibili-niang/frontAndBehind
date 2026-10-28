/**
 * AuthGithub Controller - GitHub OAuth 登录（2026-10-28）
 *
 * 流程：前端弹窗按钮 → GET /api/auth/github（302 GitHub authorize）→
 *       GitHub 回调 GET /api/auth/github/callback → 换 access_token → 拉用户 →
 *       映射本地 User（gh_ 前缀，首次自动建号）→ 签发 JWT → 一次性 ticket →
 *       302 前端 callback 页 → GET /api/auth/github/exchange 换 token+userInfo → setAuth。
 *
 * 配置单一数据源：cron_config key `github_oauth` =
 *   { clientId, clientSecret, frontendBase }（frontendBase 例 https://www.fight4beauty.com/pkg-admin）。
 * 未配置时 /api/auth/github/config 返回 { enabled: false }，前端按钮提示未开放。
 */
import { randomBytes } from 'node:crypto'
import https from 'node:https'
import { routeConfig, responses } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { ctxBody, ResponseCode } from '@/utils'
import { jwtEncryption } from '@behind/utils'
import { info, error as logError } from '@/config/log4j'
import User from '@/schema/user/index'
import CronConfigRepository from '@/repository/CronConfigRepository'

const cronConfigRepo = new CronConfigRepository()

interface GithubOauthConfig {
  clientId: string
  clientSecret: string
  frontendBase: string
}

const CONFIG_KEY = 'github_oauth'

const USER_API = 'https://api.github.com/user'
const AUTHORIZE_API = 'https://github.com/login/oauth/authorize'

/** state / ticket 内存表（进程内，10 分钟过期一次性消费；单实例部署口径） */
const stateStore = new Map<string, number>()
const ticketStore = new Map<string, { token: string; userInfo: object; expires: number }>()

const saveState = (state: string): Map<string, number> => stateStore.set(state, Date.now() + 10 * 60_000)
const takeState = (state: string): boolean => {
  const exp = stateStore.get(state)
  stateStore.delete(state)
  return !!exp && exp > Date.now()
}
const saveTicket = (ticket: string, payload: { token: string; userInfo: object }): Map<string, { token: string; userInfo: object; expires: number }> =>
  ticketStore.set(ticket, { ...payload, expires: Date.now() + 5 * 60_000 })
const takeTicket = (ticket: string): { token: string; userInfo: object } | null => {
  const hit = ticketStore.get(ticket)
  ticketStore.delete(ticket)
  if (!hit || hit.expires < Date.now()) return null
  return { token: hit.token, userInfo: hit.userInfo }
}

async function getOauthConfig(): Promise<GithubOauthConfig | null> {
  const conf = await cronConfigRepo.getJson<GithubOauthConfig>(CONFIG_KEY, { clientId: '', clientSecret: '', frontendBase: '' })
  return conf.clientId && conf.clientSecret && conf.frontendBase ? conf : null
}

/**
 * token 交换专用（2026-10-28 生产实测）：服务器出站 github.com:443 被墙（000 超时），
 * 但 GitHub 官方 IP 140.82.121.4 直连正常（IP 直连 + SNI/Host 保持 github.com 即真实应答）。
 * 用 node https 显式 host=IP + servername=SNI 绕过 DNS；多 IP 顺序尝试；api.github.com 拉用户不受影响（本就通）。
 */
const GITHUB_COM_IPS = ['140.82.121.4', '140.82.114.4', '20.205.243.166']

function exchangeCodeViaIp(code: string, conf: GithubOauthConfig): Promise<{ access_token?: string; error?: string }> {
  const body = JSON.stringify({ client_id: conf.clientId, client_secret: conf.clientSecret, code })
  const attempt = (ip: string): Promise<{ access_token?: string; error?: string }> =>
    new Promise((resolve, reject) => {
      const req = https.request(
        {
          host: ip,
          servername: 'github.com',
          path: '/login/oauth/access_token',
          method: 'POST',
          timeout: 15000,
          headers: {
            Host: 'github.com',
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'Content-Length': Buffer.byteLength(body),
            'User-Agent': 'zandian-quiz'
          }
        },
        (res) => {
          let data = ''
          res.on('data', (chunk) => (data += chunk))
          res.on('end', () => {
            try {
              resolve(JSON.parse(data))
            } catch {
              reject(new Error(`GitHub 响应非 JSON: ${data.slice(0, 120)}`))
            }
          })
        }
      )
      req.on('timeout', () => req.destroy(new Error('timeout')))
      req.on('error', reject)
      req.write(body)
      req.end()
    })

  return (async () => {
    let lastErr: Error | null = null
    for (const ip of GITHUB_COM_IPS) {
      try {
        const result = await attempt(ip)
        if (result.error) return { error: result.error } // GitHub 明确应答（凭据/code 无效）不再换 IP
        return result
      } catch (e) {
        lastErr = e as Error
      }
    }
    throw lastErr ?? new Error('GitHub 全部 IP 连接失败')
  })()
}

/** userName 映射：gh_ 前缀 + login 截断（User 模型 Length max 32）；冲突补随机后缀 */
async function upsertGithubUser(login: string, avatar: string | null, githubId: number): Promise<User> {
  const base = `gh_${login}`.slice(0, 30)
  let userName = base
  const exists = await User.findOne({ where: { userName: base } as any })
  if (exists) return exists
  // 截断后与其他用户撞名时补随机后缀重试
  for (let i = 0; i < 3; i++) {
    const clash = await User.findOne({ where: { userName } as any })
    if (!clash) break
    userName = `${base.slice(0, 28)}${randomBytes(1).toString('hex')}`
  }
  return User.create({
    userName,
    password: randomBytes(24).toString('hex'), // 随机不可逆：GitHub 用户不走密码登录
    avatar,
    roleId: 1,
    isAdmin: false,
    status: 1
  } as any)
}

class AuthGithubController {
  /** 前端弹窗探测：GitHub 登录是否已配置开放 */
  @routeConfig({ method: 'get', path: '/auth/github/config', summary: 'GitHub 登录配置探测', tags: ['GitHub登录'] })
  @responses({ 200: { description: 'OK' } } as any)
  async config(ctx: Context) {
    const conf = await getOauthConfig()
    ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: 'ok', data: { enabled: !!conf } })
  }

  /** 302 跳 GitHub 授权页（未配置 302 回前端带错误参数） */
  @routeConfig({ method: 'get', path: '/auth/github', summary: 'GitHub OAuth 授权入口', tags: ['GitHub登录'] })
  @responses({ 302: { description: 'redirect' } } as any)
  async authorize(ctx: Context) {
    const conf = await getOauthConfig()
    if (!conf) {
      ctx.redirect(`${conf?.frontendBase || ''}/?github_error=not_configured`)
      return
    }
    const state = randomBytes(12).toString('hex')
    saveState(state)
    // redirect_uri 不传——GitHub 直接用 OAuth App 配置的 callback URL（应配 https://api.<域>/api/auth/github/callback）
    ctx.redirect(`${AUTHORIZE_API}?client_id=${encodeURIComponent(conf.clientId)}&scope=read:user&state=${state}`)
  }

  /** GitHub 回调：换 token → 拉用户 → 映射/建号 → 签发本地 JWT → 一次性 ticket → 302 前端 callback 页 */
  @routeConfig({ method: 'get', path: '/auth/github/callback', summary: 'GitHub OAuth 回调', tags: ['GitHub登录'] })
  @responses({ 302: { description: 'redirect' } } as any)
  async callback(ctx: Context) {
    const conf = (await getOauthConfig()) || { clientId: '', clientSecret: '', frontendBase: '' }
    const back = (err?: string, ticket?: string) => {
      // 落地点用首页 query（2026-10-28：/auth/github-callback 独立页路由在部分构建下
      // 因循环依赖初始化失败不注册，首页必可达；App.vue 全局消费 github_ticket/github_error）
      const base = conf.frontendBase || ''
      if (err) return ctx.redirect(`${base}/?github_error=${err}`)
      ctx.redirect(`${base}/?github_ticket=${ticket}`)
    }
    try {
      const { code, state } = ctx.query as { code?: string; state?: string }
      if (!code || !state || !takeState(state)) {
        logError('[GithubOAuth] 回调 state 校验失败')
        return back('state')
      }
      // code → access_token（IP 直连绕 github.com DNS 阻断，见 exchangeCodeViaIp 注释）
      const tokenJson = await exchangeCodeViaIp(code, conf)
      const accessToken = tokenJson?.access_token
      if (!accessToken) {
        logError(`[GithubOAuth] 换 token 失败: ${JSON.stringify(tokenJson)?.slice(0, 200)}`)
        return back('token')
      }
      // access_token → GitHub 用户
      const userRes = await fetch(USER_API, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json', 'User-Agent': 'zandian-quiz' }
      })
      const gh: any = await userRes.json().catch(() => null)
      if (!gh?.id || !gh?.login) {
        logError('[GithubOAuth] 拉取 GitHub 用户失败')
        return back('user')
      }
      // 映射/建号 + 签发本地 JWT
      const user = await upsertGithubUser(String(gh.login), gh.avatar_url ?? null, Number(gh.id))
      const plain = user.toJSON()
      const { password: _, ...userWithoutPassword } = plain
      const jwt = jwtEncryption(userWithoutPassword)
      const userInfo = { id: plain.id, userName: plain.userName, avatar: plain.avatar ?? gh.avatar_url ?? null }
      const ticket = randomBytes(16).toString('hex')
      saveTicket(ticket, { token: jwt, userInfo })
      info(`[GithubOAuth] GitHub 用户登录 userName=${plain.userName}`)
      return back(undefined, ticket)
    } catch (e) {
      logError(`[GithubOAuth] 回调异常: ${String((e as Error)?.message || e).slice(0, 200)}`)
      return back('server')
    }
  }

  /** 前端 callback 页用 ticket 一次性换取 token+userInfo（交换后 ticket 即失效） */
  @routeConfig({ method: 'get', path: '/auth/github/exchange', summary: 'ticket 换取登录态（一次性）', tags: ['GitHub登录'] })
  @responses({ 200: { description: 'OK' } } as any)
  async exchange(ctx: Context) {
    const { ticket } = ctx.query as { ticket?: string }
    const hit = ticket ? takeTicket(ticket) : null
    if (!hit) {
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: '票据无效或已过期', data: null })
      return
    }
    ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: 'ok', data: hit })
  }
}

export default AuthGithubController
