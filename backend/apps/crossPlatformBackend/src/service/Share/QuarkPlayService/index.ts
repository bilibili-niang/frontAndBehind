/**
 * 夸克分享视频在线播放服务（2026-10-05）
 *
 * 实测结论（本日链路探测，样例 pwd_id=aba0915d6e5e）：
 * - 匿名调 sharepage/preview 一律 41020「转存文件token校验异常」（drive-h/drive-pc 同灭）→ 必须带登录 cookie
 * - 列表条目的 share_fid_token 每次会话轮换 → 播放时必须现拉 detail 取新 token，树缓存里的 fid 只用于定位节点
 * - detail 条目 preview_url 是封面缩略图（image/webp）不是视频流
 * - 夸克 CDN（dl-*.drive.quark.cn）CORS 回显任意 Origin + 支持 Range → m3u8 浏览器直拉，后端零代理流量
 *
 * 链路：cron_config 键 quark_play_cookie（{ cookie }）→ token → 沿树祖先链逐层 detail 定位 fid
 *      → preview(fid_list, fid_token_list) → video_list 取最高分辨率 m3u8
 */

import CronConfigRepository from '@/repository/CronConfigRepository'
import ShareRepository from '@/repository/ShareRepository'
import { BusinessError } from '@behind/utils'
import { DESKTOP_UA, requestWithTimeout } from '@/utils/httpFetch'
import { info as logInfo, error as logError } from '@/config/log4j'
import type { FileTreeNode, Share } from '@/schema/share/Share'

const CONFIG_KEY = 'quark_play_cookie'

export interface QuarkPlayCookieConfig {
  /** 夸克网页版登录 cookie 整串（__puus/__pus 等），从浏览器 F12 复制 */
  cookie: string
}

/** 读取播放 cookie 配置（未配置时 cookie 为空串） */
export async function getQuarkPlayCookieConfig(): Promise<QuarkPlayCookieConfig & { updatedAt: Date | null }> {
  const repo = new CronConfigRepository()
  const config = await repo.getJson<QuarkPlayCookieConfig>(CONFIG_KEY, { cookie: '' })
  const row = await repo.findByKey(CONFIG_KEY)
  return { cookie: config.cookie || '', updatedAt: (row as any)?.updatedAt ?? null }
}

/** 保存播放 cookie 配置（设置页入口；全量替换） */
export async function saveQuarkPlayCookie(cookie: string): Promise<void> {
  const trimmed = cookie.trim()
  if (!trimmed) throw new BusinessError('cookie 不能为空')
  await new CronConfigRepository().setJson(CONFIG_KEY, { cookie: trimmed } satisfies QuarkPlayCookieConfig, '夸克在线播放登录 cookie（QuarkPlayService）')
}

/** cookie 脱敏预览（前 6 后 4；敏感凭据不回传全量） */
export function maskCookie(cookie: string): string {
  if (!cookie) return ''
  if (cookie.length <= 12) return '****'
  return `${cookie.slice(0, 6)}...${cookie.slice(-4)}（${cookie.length} 字符）`
}

interface QuarkShareEntry {
  fid: string
  file_name: string
  share_fid_token?: string
  dir?: boolean
  size?: number
  duration?: number
}

export interface QuarkPlayUrl {
  /** 播放地址（m3u8） */
  url: string
  /** 文件名 */
  name: string
  /** 视频时长（秒，列表接口直出） */
  duration: number | null
  /** 分辨率档位（high/super/...，接口原值） */
  resolution: string | null
}

/** 夸克接口统一请求（带登录 cookie；HTTP 404 等非 JSON 错误归一为 code 形态） */
async function quarkApi(url: string, init: RequestInit, cookie: string): Promise<any> {
  const res = await requestWithTimeout(
    url,
    {
      ...init,
      headers: {
        'user-agent': DESKTOP_UA,
        referer: 'https://pan.quark.cn/',
        cookie,
        ...(init.headers as Record<string, string> | undefined),
      },
    },
    12000
  )
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    if (body && typeof body === 'object' && body.code !== undefined) return body
    throw new BusinessError(`夸克接口 HTTP ${res.status}`)
  }
  return res.json()
}

/** token → stoken（passcode 传提取码，无码传空串） */
async function fetchStoken(pwdId: string, passcode: string, cookie: string): Promise<string> {
  const json = await quarkApi(
    'https://drive-h.quark.cn/1/clouddrive/share/sharepage/token?pr=ucpro&fr=pc',
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pwd_id: pwdId, passcode }) },
    cookie
  )
  if (json?.code !== 0) {
    throw new BusinessError(Number(json?.code) === 41008 ? '该分享需要提取码且资源未记录提取码' : `夸克 token 接口失败: ${json?.message || `code ${json?.code}`}`)
  }
  const stoken = String(json?.data?.stoken || '')
  if (!stoken) throw new BusinessError('夸克 token 接口未返回 stoken')
  return stoken
}

/** 列指定目录一层（分页拉全；找到目标即提前止页） */
async function listDirAll(pwdId: string, stoken: string, pdirFid: string, cookie: string, hit?: (entry: QuarkShareEntry) => boolean): Promise<QuarkShareEntry[]> {
  const all: QuarkShareEntry[] = []
  for (let page = 1; page <= 50; page += 1) {
    const params = new URLSearchParams({
      pr: 'ucpro', fr: 'pc', pwd_id: pwdId, stoken, pdir_fid: pdirFid,
      _page: String(page), _size: '100', _fetch_banner: '0', _fetch_share: '1', _fetch_total: '1',
      _sort: 'file_type:asc,file_name:asc',
    })
    const json = await quarkApi(`https://drive-pc.quark.cn/1/clouddrive/share/sharepage/detail?${params}`, { method: 'GET' }, cookie)
    if (json?.code !== 0) throw new BusinessError(`夸克目录接口失败: ${json?.message || `code ${json?.code}`}`)
    const list: QuarkShareEntry[] = json?.data?.list || []
    all.push(...list)
    const total = Number(json?.data?.metadata?._total ?? 0)
    if (hit && list.some(hit)) break
    if (list.length === 0 || all.length >= total) break
  }
  return all
}

/** 在树中按 fid 找节点，返回根→目标的父目录 fid 链（不含目标自身）。
 *  树根是合成节点（quarkProber 只给 name/type/children，无 fid）——无 fid 的目录不进链，
 *  合成根的 children 即 pdir_fid='0' 那一层列表。 */
function findAncestorFidChain(root: FileTreeNode, fid: string): string[] {
  const walk = (node: FileTreeNode, chain: string[]): string[] | null => {
    if (node.fid === fid) return chain
    const nextChain = node.type === 'dir' && node.fid ? [...chain, String(node.fid)] : chain
    for (const child of node.children ?? []) {
      const hit = walk(child, nextChain)
      if (hit) return hit
    }
    return null
  }
  return walk(root, [])
}

/**
 * 取夸克分享内指定文件的在线播放地址
 * @param shareId 资源 id
 * @param fid 文件树节点 fid（树缓存定位用）
 */
export async function getQuarkPlayUrl(shareId: string, fid: string): Promise<QuarkPlayUrl> {
  const share = await new ShareRepository().findOneWhere({ id: shareId })
  if (!share) throw new BusinessError('资源不存在')
  if (share.platform !== 'QUARK') throw new BusinessError('仅夸克资源支持在线播放')

  const config = await getQuarkPlayCookieConfig()
  if (!config.cookie) throw new BusinessError('夸克播放未配置登录 cookie：请在「系统设置 → 夸克播放配置」粘贴夸克网页版 cookie')

  const pwdId = (share.url || '').match(/\/s\/([a-zA-Z0-9_-]{6,})/)?.[1]
  if (!pwdId) throw new BusinessError('夸克链接无法解析 pwd_id')

  const stoken = await fetchStoken(pwdId, (share.extractCode || '').trim(), config.cookie)

  if (!share.fileTree?.tree) throw new BusinessError('该资源尚无文件树，请先刷新文件树')
  const chain = findAncestorFidChain(share.fileTree.tree, fid)
  if (!chain) throw new BusinessError('文件树中找不到该文件（fid 不匹配），请先刷新文件树')

  // 沿祖先链逐层列出：每层找下一层目录；最后一层列表里同时可能直接命中目标
  let entries = await listDirAll(pwdId, stoken, '0', config.cookie, (e) => e.fid === fid || chain.includes(e.fid))
  for (const dirFid of chain) {
    const entry = entries.find((e) => e.fid === dirFid)
    if (!entry) throw new BusinessError('目录定位失败：分享内容与文件树不一致，请先刷新文件树')
    if (entry.fid === fid) break
    entries = await listDirAll(pwdId, stoken, dirFid, config.cookie, (e) => e.fid === fid)
  }
  const target = entries.find((e) => e.fid === fid)
  if (!target) throw new BusinessError('文件定位失败：分享内容与文件树不一致，请先刷新文件树')
  if (!target.share_fid_token) throw new BusinessError('列表未返回该文件的 share_fid_token，无法调预览接口')

  const params = new URLSearchParams({
    pr: 'ucpro', fr: 'pc', pwd_id: pwdId, stoken,
    fid_list: JSON.stringify([target.fid]),
    fid_token_list: JSON.stringify([target.share_fid_token]),
  })
  const preview = await quarkApi(`https://drive-h.quark.cn/1/clouddrive/share/sharepage/preview?${params}`, { method: 'GET' }, config.cookie)
  if (preview?.code !== 0) {
    logError(`[QuarkPlay] preview 失败 shareId=${shareId} fid=${fid} 响应=${JSON.stringify(preview).slice(0, 500)}`)
    throw new BusinessError(`夸克预览接口失败（code ${preview?.code}）: ${preview?.message || '未知错误'}`)
  }
  // video_list 为分辨率档位数组（high/super/...），取最后一档（最高清）；形状未知时落 app_log 便于校准
  const videoList: Array<{ url?: string; resolution?: string }> = preview?.data?.video_list || []
  const playable = videoList.filter((v) => v.url)
  if (playable.length === 0) {
    logInfo(`[QuarkPlay] preview 响应无 video_list.url shareId=${shareId} fid=${fid} data=${JSON.stringify(preview?.data || {}).slice(0, 800)}`)
    throw new BusinessError('预览接口未返回视频流（该文件可能不支持在线转码播放）')
  }
  const best = playable[playable.length - 1]
  return {
    url: String(best.url),
    name: target.file_name,
    duration: typeof target.duration === 'number' && target.duration > 0 ? target.duration : null,
    resolution: best.resolution ?? null,
  }
}
