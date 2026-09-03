/**
 * 百度目录树 demo 共用库：cookieJar + fetch 包装
 *
 * 运行方式统一：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/baidu-tree-demo/<step>.ts
 */

export const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

/** 手写 cookie jar：Node fetch 不自动管 cookie，全靠这里收发 */
export class CookieJar {
  private store = new Map<string, string>()

  /** 从 set-cookie 响应头收集（只取 name=value，丢弃属性） */
  collect(res: Response) {
    const setCookies = (res.headers as any).getSetCookie?.() || []
    for (const sc of setCookies) {
      const [pair] = sc.split(';')
      const eq = pair.indexOf('=')
      if (eq > 0) this.store.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim())
    }
    return setCookies.length
  }

  /** 拼请求 Cookie 头 */
  header(): string {
    return [...this.store.entries()].map(([k, v]) => `${k}=${v}`).join('; ')
  }

  names(): string[] {
    return [...this.store.keys()]
  }

  get(name: string): string | undefined {
    return this.store.get(name)
  }
}

/** 从分享 URL 提取 surl：/s/1abc123 → abc123（短链开头的 1 是固定前缀不是数据） */
export function extractSurl(url: string): string {
  const m = url.match(/pan\.baidu\.com\/s\/1?([A-Za-z0-9_-]+)/)
  if (!m) throw new Error(`无法从 URL 提取 surl: ${url}`)
  return m[1]
}

export interface FetchOpts extends RequestInit {
  jar: CookieJar
  referer?: string
}

/** 带 cookie jar 的 fetch：请求前注入 Cookie，响应后回收 set-cookie */
export async function jarFetch(url: string, opts: FetchOpts): Promise<Response> {
  const { jar, referer, headers, ...rest } = opts
  const cookie = jar.header()
  const res = await fetch(url, {
    ...rest,
    headers: {
      'user-agent': UA,
      'accept-language': 'zh-CN,zh;q=0.9',
      ...(referer ? { referer } : {}),
      ...(cookie ? { cookie } : {}),
      ...(headers as Record<string, string> | undefined),
    },
    signal: AbortSignal.timeout(15000),
  })
  jar.collect(res)
  return res
}

export const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export const ts = () => new Date().toISOString().slice(11, 23)
export const log = (lvl: string, msg: string) => console.log(`[${ts()}] [${lvl}] ${msg}`)

/** 金样本（DB linkStatus=1 带码实测有效特征「输入提取码」） */
export const GOLDEN = {
  url: 'https://pan.baidu.com/s/13GAa9mMK34VsHtLrCJjHUg',
  code: 'sasx',
}
