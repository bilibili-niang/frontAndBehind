import path from 'path'
import fs from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { Context } from 'koa'
import { ensureDirSync } from '@behind/common'
import { warn as logWarn } from '@/config/log4j'
import { isR2Configured, putR2Object, R2_PUBLIC_BASE } from '@/service/Share/FrameCoverService/r2Client'

/**
 * 上传文件类型
 */
export interface KoaBodyFile {
  filepath?: string
  path?: string
  size?: number
  type?: string
  mimetype?: string
  name?: string
  originalFilename?: string
}

/**
 * 上传结果
 */
export interface UploadResult {
  url: string
  uri: string
  size: number
  mime: string
  filename: string
  /**
   * 是否已执行图片压缩（可选，向后兼容：controller 层压缩成功后回填）
   * 压缩为原地替换，filename/url 不变；true 时实际文件已小于 size 记录的体积
   */
  optimized?: boolean
  /** 压缩前文件体积（字节）；仅在 optimized 为 true 时有意义 */
  beforeSize?: number
}

/**
 * 上传 Service
 * 处理文件上传相关的业务逻辑
 */
/** R2 上传对象前缀：Worker poster-proxy 只放行该前缀下的严格正则路径 */
export const UPLOAD_R2_PREFIX = 'affordable-drama'

/** 是否图片 MIME（只有图片走 R2 图片域，其他类型保持本地路径返回） */
export function isImageMime(mime?: string | null): boolean {
  return typeof mime === 'string' && mime.toLowerCase().startsWith('image/')
}

/**
 * 构造上传转存 R2 的 key：`affordable-drama/<md5>/<md5>-0s.jpg`
 *
 * 必须是 Worker 严格正则 `affordable-drama/<32hex>/<32hex>-<N>s.jpg` 的形态，
 * 否则 Worker 返回 400 bad path。用内容 md5 作两段 32hex，同图重复上传幂等覆盖。
 * 纯函数，便于单测（不做 IO）。
 */
export function buildUploadR2Key(contentMd5: string): string {
  return `${UPLOAD_R2_PREFIX}/${contentMd5}/${contentMd5}-0s.jpg`
}

export class UploadService {
  /** R2 是否可用（controller 用它决定压缩是否需要同步等待） */
  willStoreToR2(): boolean {
    return isR2Configured()
  }

  /**
   * 确保上传目录存在
   */
  ensureUploadDir(absUploadDir: string): void {
    try {
      ensureDirSync(absUploadDir)
    } catch (e) {
      // 不中断流程（后续写文件会自然报错），但需入 app_log 可检索（2026-10-26 A2）
      logWarn(`[UploadService] 上传目录创建失败 dir=${absUploadDir}: ${(e as Error)?.message}`)
    }
  }

  /**
   * 获取安全的文件名
   */
  getSafeFilename(file: KoaBodyFile): string {
    const fp = (file.filepath || file.path || '') as string
    return path.basename(fp)
  }

  /**
   * 构建公共访问 URL
   */
  buildPublicUrl(_ctx: Context, filename: string): string {
    return `/upload/${filename}`
  }

  /**
   * 把本地临时文件转存到 R2 并把 url/uri 改为绝对地址。
   *
   * 背景：buildPublicUrl 产出根相对路径 `/upload/xxx`，dev 靠 vite proxy 能显示，
   * 但生产前端域名与后端网关不同（play.fight4beauty.com），根相对路径会解析到
   * 前端域名下导致裂图。这里转存 R2 并返回 img.fight4beauty.com 绝对 URL。
   *
   * 契约（2026-12-27 修正）：url 与 uri 都必须可直接当图片 src 使用。
   * 历史实现里 uri 是裸文件名，前端组件（image-uploader / jsf widgets）按
   * `uri || url` 优先取值，取到裸文件名后 onload 失败 → 上传被判定失败/裂图。
   * 因此转存成功后 uri 与 url 同为绝对地址；未转存（非图片/未配置/失败）时保持原值。
   *
   * 降级：只有图片走 R2（其余类型保持本地路径，避免把附件/视频塞进图片展示域）；
   * R2 未配置或 PUT 失败时返回原结果并记 warn，不阻断上传本身。
   */
  async uploadToR2(target: KoaBodyFile, result: UploadResult): Promise<UploadResult> {
    if (!isR2Configured()) return result

    const mime = (target.mimetype || target.type || 'application/octet-stream') as string
    // 非图片不转存：图片展示域不接受附件/视频，且 key 强制定为 .jpg 会产生语义错位
    if (!isImageMime(mime)) return result

    const filepath = (target.filepath || target.path) as string
    if (!filepath) return result

    try {
      const body: Buffer = await fs.readFile(filepath)
      const key = buildUploadR2Key(createHash('md5').update(body).digest('hex'))
      await putR2Object(key, body, mime)

      const absUrl = `${R2_PUBLIC_BASE}/${key}`
      return {
        ...result,
        url: absUrl,
        uri: absUrl
      }
    } catch (e) {
      // 降级纪律：转存失败不影响上传本身，保留本地路径（前端同源可访问）并留日志便于统计
      logWarn(`[UploadService] R2 转存失败，降级本地路径 filename=${result.filename}: ${(e as Error)?.message}`)
      return result
    }
  }

  /**
   * 处理单文件上传
   * @param file 上传的文件
   * @param ctx Koa 上下文
   * @returns 上传结果
   */
  processSingleFile(file: KoaBodyFile, ctx: Context): UploadResult {
    const filename = this.getSafeFilename(file)
    const url = this.buildPublicUrl(ctx, filename)

    return {
      url,
      // uri 与 url 同为可访问地址（历史是裸文件名，前端按 uri || url 取值后无法当 src 用）
      uri: url,
      size: file.size || 0,
      mime: (file.mimetype || file.type || ''),
      filename: (file.originalFilename || file.name || filename)
    }
  }

  /**
   * 处理批量文件上传
   * @param files 上传的文件数组
   * @param ctx Koa 上下文
   * @returns 上传结果数组
   */
  processBatchFiles(files: KoaBodyFile[], ctx: Context): UploadResult[] {
    return files
      .filter(f => f && (f.filepath || f.path))
      .map(f => this.processSingleFile(f, ctx))
  }
}

export const uploadService = new UploadService()
