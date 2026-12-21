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
export class UploadService {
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
   * 把本地临时文件转存到 R2 并把 result.url 改为绝对 URL。
   *
   * 背景：buildPublicUrl 产出根相对路径 `/upload/xxx`，dev 靠 vite proxy 能显示，
   * 但生产前端域名与后端网关不同（play.fight4beauty.com），根相对路径会解析到
   * 前端域名下导致裂图。这里转存 R2 并返回 img.fight4beauty.com 绝对 URL。
   * key 必须符合 Worker poster-proxy 严格正则 affordable-drama/<32hex>/<32hex>-<N>s.jpg，
   * 否则 Worker 返回 400 bad path（实测任意前缀不放行）。
   *
   * 凭据缺失时静默降级为本地路径（本地 dev 无 R2 凭据，保持原有行为可测）；
   * R2 上传失败时抛错由 controller 决定是否降级，避免“假装成功但图裂”。
   */
  async uploadToR2(target: KoaBodyFile, result: UploadResult): Promise<UploadResult> {
    if (!isR2Configured()) return result

    const filepath = (target.filepath || target.path) as string
    if (!filepath) return result

    const mime = (target.mimetype || target.type || 'application/octet-stream') as string
    const body: Buffer = await fs.readFile(filepath)
    // Worker poster-proxy 放行的是严格正则：affordable-drama/<32hex>/<32hex>-<N>s.jpg
    // （不是任意前缀——实测 affordable-drama/upload/... 返回 400 bad path，
    //  而符合正则的路径返回 404 对象不存在，证明格式正确才放行）。
    // 用内容 md5 作两段 32hex，幂等：同图重复上传覆盖同一 key。
    const hex = createHash('md5').update(body).digest('hex')
    const key = `affordable-drama/${hex}/${hex}-0s.jpg`

    await putR2Object(key, body, mime)

    return {
      ...result,
      url: `${R2_PUBLIC_BASE}/${key}`,
      uri: key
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
      uri: filename,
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
