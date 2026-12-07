/**
 * 富化 work 归一到资源主绑定条目（e: 键）的判定纯函数（2026-12-07 作品重复卡根治）。
 *
 * 背景：一个资源同时挂 e: 镜像边（tmdbMeta 主绑定）与 t: 证据边（works 富化），
 * 当 work 标题与主绑定同作（如「诡秘之主 第1季」vs「诡秘之主」）时会裂成两张作品卡，
 * 同一批资源被双卡重复计数——手动重绑后「源卡空、目标卡不涨」即由此而来。
 * 本函数让写边阶段就把同作 work 直接挂到主绑定 e: 条目，从源头断根。
 *
 * 依赖 cleanTitle（ItemAutoMatchService 下的独立纯函数文件），不反向 import 任何 service，无循环依赖。
 */
import { cleanTitle } from '@/service/Share/ItemAutoMatchService/cleanTitle'

/** 作品身份比对用的强归一：剥季词/技术词/扩展名/季集标记 + 去标点空白 */
export function identityKey(title: string): string {
  const c = cleanTitle(title)
  // cleanTitle 剥「S1」「第1季」但不剥连写季集标记 S01E01 / S1E2，补一刀防同作漏归一
  const noEpisode = c.main.replace(/\bS\d{1,2}\s*E\d{1,3}\b/gi, ' ')
  const squash = (s: string) => String(s ?? '').toLowerCase().replace(/[\s:：,，.。!！?？'’"“”\-_～~｜|·()（）【】\[\]]/g, '')
  return squash(noEpisode) || squash(title)
}

export interface AdoptableWork {
  title: string
  mediaType?: string | null
}

export interface PrimaryBinding {
  itemId: string
  title: string
  kind: string
}

/**
 * work 是否应归一到主绑定条目。条件全满足才归一（保守，避免合集/多作品资源误并）：
 * 1. 主绑定条目存在且有标题；
 * 2. work 无自身正外部 ID（否则它本就该落自己的 e: 键）；
 * 3. work 与主绑定标题强归一后相等或互含（互含需短侧 ≥2 字符，防单字误命中）；
 * 4. kind 一致（movie/tv/... 不同不并）。
 */
export function shouldAdoptByPrimary(
  work: AdoptableWork,
  primary: PrimaryBinding,
  workExternalId: string
): boolean {
  if (!primary.itemId || !primary.title) return false
  if (workExternalId) return false
  if (String(work.mediaType ?? 'other') !== primary.kind) return false
  const a = identityKey(work.title)
  const b = identityKey(primary.title)
  if (!a || !b) return false
  if (a === b) return true
  const short = Math.min(a.length, b.length)
  if (short < 2) return false
  return a.includes(b) || b.includes(a)
}
