/**
 * @file 缩略图服务
 * @description 负责图片和视频文件的缩略图生成、存储和管理
 *
 * 功能特性：
 * - 图片缩略图：使用 sharp 库，支持 jpg/png/gif/webp 等格式
 * - 视频缩略图：使用 ffmpeg 命令行工具提取视频帧
 * - 统一存储在 .thumbnails/<年>/<月>/ 目录下
 * - 缩略图格式统一转为 webp，控制在 100KB 以内
 * - 使用 file_path 作为唯一标识，不再依赖 files 表的自增 ID
 */
import path from 'path'
import fs from 'fs/promises'
import { existsSync } from 'fs'
import { exec } from 'child_process'
import { promisify } from 'util'
import sharp from 'sharp'
import { fileThumbnailRepo } from '../repository/sequelize'
import { ThumbnailType, ThumbnailFormat } from '../schema/fileThumbnail'

const execAsync = promisify(exec)

// 缩略图配置
const THUMBNAIL_CONFIG = {
  // 缩略图尺寸
  width: 200,
  height: 200,
  // 压缩质量 (1-100)
  quality: 80,
  // 最大文件大小 (字节)，超过则进一步压缩
  maxFileSize: 100 * 1024, // 100KB
  // 缩略图存储根目录（项目目录下）
  storageDir: '.thumbnails',
  // 图片支持的扩展名
  imageExtensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'tiff', 'svg'],
  // 视频支持的扩展名
  videoExtensions: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'm4v'],
}

export interface ThumbnailResult {
  success: boolean
  thumbnailPath?: string
  thumbnailUrl?: string
  width: number
  height: number
  fileSize: number
  format: string
  error?: string
}

export interface ThumbnailInfo {
  id: number
  filePath: string
  thumbnailPath: string
  thumbnailUrl: string
  thumbnailType: string
  width: number
  height: number
  fileSize: number
  format: string
  originalSize: number
}

/**
 * 缩略图服务类
 */
export class ThumbnailService {
  private static instance: ThumbnailService | null = null
  private storageBaseDir: string

  constructor() {
    // 存储基础目录为项目根目录下的 .thumbnails
    this.storageBaseDir = path.resolve(process.cwd(), THUMBNAIL_CONFIG.storageDir)
  }

  /**
   * 获取单例实例
   */
  static getInstance(): ThumbnailService {
    if (!ThumbnailService.instance) {
      ThumbnailService.instance = new ThumbnailService()
    }
    return ThumbnailService.instance
  }

  /**
   * 判断文件是否为图片
   */
  isImageFile(extension: string): boolean {
    return THUMBNAIL_CONFIG.imageExtensions.includes(extension.toLowerCase())
  }

  /**
   * 判断文件是否为视频
   */
  isVideoFile(extension: string): boolean {
    return THUMBNAIL_CONFIG.videoExtensions.includes(extension.toLowerCase())
  }

  /**
   * 判断是否为支持的媒体文件
   */
  isMediaFile(extension: string): boolean {
    return this.isImageFile(extension) || this.isVideoFile(extension)
  }

  /**
   * 生成图片缩略图
   * 使用 sharp 库将图片缩放并转为 webp 格式
   */
  async generateImageThumbnail(
    filePath: string,
    originalSize: number
  ): Promise<ThumbnailResult> {
    try {
      // 检查文件是否存在
      if (!existsSync(filePath)) {
        return { success: false, width: 0, height: 0, fileSize: 0, format: '', error: 'File not found' }
      }

      // 获取输出目录和文件名
      const outputDir = await this.getStorageDir()
      const outputFileName = this.generateThumbnailName(filePath, ThumbnailType.IMAGE, ThumbnailFormat.WEBP)
      const outputPath = path.join(outputDir, outputFileName)

      // 使用 sharp 处理图片
      let image: sharp.Sharp
      try {
        image = sharp(filePath)
        await image.metadata()
      } catch (sharpError: any) {
        console.warn(`[ThumbnailService] 图片格式不支持或文件已损坏，跳过缩略图生成: ${filePath}`)
        return {
          success: false,
          width: 0,
          height: 0,
          fileSize: 0,
          format: '',
          error: `Unsupported image format: ${sharpError.message}`
        }
      }

      const metadata = await image.metadata()

      // 计算缩放后的尺寸（保持宽高比）
      let targetWidth = THUMBNAIL_CONFIG.width
      let targetHeight = THUMBNAIL_CONFIG.height

      if (metadata.width && metadata.height) {
        const ratio = Math.min(
          THUMBNAIL_CONFIG.width / metadata.width,
          THUMBNAIL_CONFIG.height / metadata.height
        )
        targetWidth = Math.round(metadata.width * ratio)
        targetHeight = Math.round(metadata.height * ratio)
      }

      // 转为 webp 格式并压缩
      await image
        .resize(targetWidth, targetHeight, {
          fit: 'inside',
          withoutEnlargement: true
        })
        .webp({ quality: THUMBNAIL_CONFIG.quality })
        .toFile(outputPath)

      // 检查文件大小，如果超过限制则进一步压缩
      let stats = await fs.stat(outputPath)
      let quality = THUMBNAIL_CONFIG.quality

      while (stats.size > THUMBNAIL_CONFIG.maxFileSize && quality > 10) {
        quality -= 10
        await sharp(filePath)
          .resize(targetWidth, targetHeight, {
            fit: 'inside',
            withoutEnlargement: true
          })
          .webp({ quality })
          .toFile(outputPath)
        stats = await fs.stat(outputPath)
      }

      // 获取最终的元数据
      const finalMetadata = await sharp(outputPath).metadata()

      return {
        success: true,
        thumbnailPath: outputPath,
        width: finalMetadata.width || targetWidth,
        height: finalMetadata.height || targetHeight,
        fileSize: stats.size,
        format: ThumbnailFormat.WEBP
      }
    } catch (error: any) {
      console.warn(`[ThumbnailService] 生成图片缩略图失败（跳过）: ${filePath}`)
      return {
        success: false,
        width: 0,
        height: 0,
        fileSize: 0,
        format: '',
        error: error.message || 'Failed to generate image thumbnail'
      }
    }
  }

  /**
   * 生成视频缩略图
   * 使用 ffmpeg 提取视频第1秒的帧
   */
  async generateVideoThumbnail(
    filePath: string,
    originalSize: number
  ): Promise<ThumbnailResult> {
    try {
      // 检查文件是否存在
      if (!existsSync(filePath)) {
        return { success: false, width: 0, height: 0, fileSize: 0, format: '', error: 'File not found' }
      }

      // 检查 ffmpeg 是否可用
      const ffmpegAvailable = await this.checkFfmpegAvailable()
      if (!ffmpegAvailable) {
        return {
          success: false,
          width: 0,
          height: 0,
          fileSize: 0,
          format: '',
          error: 'FFmpeg is not available. Please install ffmpeg to generate video thumbnails.'
        }
      }

      // 获取输出目录和文件名
      const outputDir = await this.getStorageDir()
      const outputFileName = this.generateThumbnailName(filePath, ThumbnailType.VIDEO, ThumbnailFormat.WEBP)
      const outputPath = path.join(outputDir, outputFileName)

      // 删除已存在的文件
      if (existsSync(outputPath)) {
        await fs.unlink(outputPath)
      }

      // 使用 ffmpeg 提取视频第1秒的帧
      const command = `ffmpeg -y -i "${filePath}" -ss 00:00:01 -vframes 1 -q:v 2 -f image2 "${outputPath}"`

      await execAsync(command, { timeout: 30000 })

      // 检查输出文件
      if (!existsSync(outputPath)) {
        return {
          success: false,
          width: 0,
          height: 0,
          fileSize: 0,
          format: '',
          error: 'Failed to extract video frame'
        }
      }

      // 将提取的帧转为 webp 格式
      const tempPath = outputPath
      const finalPath = outputPath.replace(/\.\w+$/, '.webp')

      const image = sharp(tempPath)
      const metadata = await image.metadata()

      // 计算缩放后的尺寸
      let targetWidth = THUMBNAIL_CONFIG.width
      let targetHeight = THUMBNAIL_CONFIG.height

      if (metadata.width && metadata.height) {
        const ratio = Math.min(
          THUMBNAIL_CONFIG.width / metadata.width,
          THUMBNAIL_CONFIG.height / metadata.height
        )
        targetWidth = Math.round(metadata.width * ratio)
        targetHeight = Math.round(metadata.height * ratio)
      }

      // 转为 webp 格式并压缩
      await image
        .resize(targetWidth, targetHeight, {
          fit: 'inside',
          withoutEnlargement: true
        })
        .webp({ quality: THUMBNAIL_CONFIG.quality })
        .toFile(finalPath)

      // 删除临时文件
      if (tempPath !== finalPath) {
        await fs.unlink(tempPath).catch(() => {})
      }

      // 检查文件大小
      let stats = await fs.stat(finalPath)
      let quality = THUMBNAIL_CONFIG.quality

      while (stats.size > THUMBNAIL_CONFIG.maxFileSize && quality > 10) {
        quality -= 10
        await sharp(filePath)
          .resize(targetWidth, targetHeight, {
            fit: 'inside',
            withoutEnlargement: true
          })
          .webp({ quality })
          .toFile(finalPath)
        stats = await fs.stat(finalPath)
      }

      // 获取最终的元数据
      const finalMetadata = await sharp(finalPath).metadata()

      return {
        success: true,
        thumbnailPath: finalPath,
        width: finalMetadata.width || targetWidth,
        height: finalMetadata.height || targetHeight,
        fileSize: stats.size,
        format: ThumbnailFormat.WEBP
      }
    } catch (error: any) {
      console.error('[ThumbnailService] 生成视频缩略图失败:', error)
      return {
        success: false,
        width: 0,
        height: 0,
        fileSize: 0,
        format: '',
        error: error.message || 'Failed to generate video thumbnail'
      }
    }
  }

  /**
   * 生成缩略图（自动判断类型）
   */
  async generateThumbnail(
    filePath: string,
    fileId: number, // 保留兼容，但不再使用
    extension: string,
    originalSize: number
  ): Promise<ThumbnailResult> {
    const ext = extension.toLowerCase()

    if (this.isImageFile(ext)) {
      return this.generateImageThumbnail(filePath, originalSize)
    } else if (this.isVideoFile(ext)) {
      return this.generateVideoThumbnail(filePath, originalSize)
    }

    return {
      success: false,
      width: 0,
      height: 0,
      fileSize: 0,
      format: '',
      error: 'Unsupported file type'
    }
  }

  /**
   * 根据 ID 获取缩略图信息
   */
  async getThumbnailById(id: number): Promise<ThumbnailInfo | null> {
    const thumbnail = await fileThumbnailRepo.findById(BigInt(id))

    if (!thumbnail) {
      return null
    }

    // 检查缩略图文件是否存在
    if (!existsSync(thumbnail.thumbnailPath)) {
      // 文件不存在，删除记录
      await fileThumbnailRepo.deleteByFilePath(thumbnail.filePath)
      return null
    }

    return {
      id: Number(thumbnail.id),
      filePath: thumbnail.filePath,
      thumbnailPath: thumbnail.thumbnailPath,
      thumbnailUrl: this.getThumbnailUrl(thumbnail.thumbnailPath),
      thumbnailType: thumbnail.thumbnailType,
      width: thumbnail.width,
      height: thumbnail.height,
      fileSize: thumbnail.fileSize,
      format: thumbnail.format,
      originalSize: Number(thumbnail.originalSize)
    }
  }

  /**
   * 根据文件路径获取缩略图信息
   */
  async getThumbnail(filePath: string): Promise<ThumbnailInfo | null> {
    const thumbnail = await fileThumbnailRepo.findByFilePath(filePath)

    if (!thumbnail) {
      return null
    }

    // 检查缩略图文件是否存在
    if (!existsSync(thumbnail.thumbnailPath)) {
      // 文件不存在，删除记录
      await fileThumbnailRepo.deleteByFilePath(filePath)
      return null
    }

    return {
      id: Number(thumbnail.id),
      filePath: thumbnail.filePath,
      thumbnailPath: thumbnail.thumbnailPath,
      thumbnailUrl: this.getThumbnailUrl(thumbnail.thumbnailPath),
      thumbnailType: thumbnail.thumbnailType,
      width: thumbnail.width,
      height: thumbnail.height,
      fileSize: thumbnail.fileSize,
      format: thumbnail.format,
      originalSize: Number(thumbnail.originalSize)
    }
  }

  /**
   * 根据 ID 获取缩略图文件内容
   */
  async getThumbnailBufferById(id: number): Promise<Buffer | null> {
    const thumbnail = await fileThumbnailRepo.findById(BigInt(id))

    if (!thumbnail || !existsSync(thumbnail.thumbnailPath)) {
      return null
    }

    return fs.readFile(thumbnail.thumbnailPath)
  }

  /**
   * 根据文件路径获取缩略图文件内容
   */
  async getThumbnailBuffer(filePath: string): Promise<Buffer | null> {
    const thumbnail = await fileThumbnailRepo.findByFilePath(filePath)

    if (!thumbnail || !existsSync(thumbnail.thumbnailPath)) {
      return null
    }

    return fs.readFile(thumbnail.thumbnailPath)
  }

  /**
   * 保存缩略图记录到数据库
   */
  async saveThumbnailRecord(
    filePath: string,
    result: ThumbnailResult,
    thumbnailType: ThumbnailType,
    originalSize: number
  ): Promise<ThumbnailInfo | null> {
    if (!result.success || !result.thumbnailPath) {
      return null
    }

    const thumbnail = await fileThumbnailRepo.upsertThumbnail({
      filePath,
      thumbnailPath: result.thumbnailPath,
      thumbnailType,
      width: result.width,
      height: result.height,
      fileSize: result.fileSize,
      format: result.format,
      originalSize
    })

    return {
      id: Number(thumbnail.id),
      filePath: thumbnail.filePath,
      thumbnailPath: thumbnail.thumbnailPath,
      thumbnailUrl: this.getThumbnailUrl(thumbnail.thumbnailPath),
      thumbnailType: thumbnail.thumbnailType,
      width: thumbnail.width,
      height: thumbnail.height,
      fileSize: thumbnail.fileSize,
      format: thumbnail.format,
      originalSize: Number(thumbnail.originalSize)
    }
  }

  /**
   * 删除缩略图
   */
  async deleteThumbnail(filePath: string): Promise<boolean> {
    try {
      const thumbnail = await fileThumbnailRepo.findByFilePath(filePath)

      if (thumbnail && existsSync(thumbnail.thumbnailPath)) {
        await fs.unlink(thumbnail.thumbnailPath)
      }

      await fileThumbnailRepo.deleteByFilePath(filePath)
      return true
    } catch (error) {
      console.error('[ThumbnailService] 删除缩略图失败:', error)
      return false
    }
  }

  /**
   * 获取缩略图统计信息
   */
  async getStats(): Promise<{
    totalThumbnails: number
    totalSize: number
    totalSizeFormatted: string
    byType: Record<string, number>
  }> {
    const stats = await fileThumbnailRepo.getStats()

    return {
      ...stats,
      totalSizeFormatted: this.formatFileSize(stats.totalSize)
    }
  }

  /**
   * 批量生成缩略图
   */
  async generateThumbnails(
    files: Array<{
      id: number
      path: string
      extension: string
      size: number
    }>
  ): Promise<Array<{
    filePath: string
    success: boolean
    thumbnailInfo?: ThumbnailInfo
    error?: string
  }>> {
    const results = []

    for (const file of files) {
      if (!this.isMediaFile(file.extension)) {
        results.push({
          filePath: file.path,
          success: false,
          error: 'Not a media file'
        })
        continue
      }

      try {
        const result = await this.generateThumbnail(
          file.path,
          file.id, // 保留兼容，但不再使用
          file.extension,
          file.size
        )

        if (result.success) {
          const thumbnailType = this.isVideoFile(file.extension)
            ? ThumbnailType.VIDEO
            : ThumbnailType.IMAGE

          const thumbnailInfo = await this.saveThumbnailRecord(
            file.path,
            result,
            thumbnailType,
            file.size
          )

          results.push({
            filePath: file.path,
            success: true,
            thumbnailInfo: thumbnailInfo || undefined
          })
        } else {
          results.push({
            filePath: file.path,
            success: false,
            error: result.error
          })
        }
      } catch (error: any) {
        results.push({
          filePath: file.path,
          success: false,
          error: error.message
        })
      }
    }

    return results
  }

  /**
   * 获取存储目录（按年月分组）
   */
  private async getStorageDir(): Promise<string> {
    const now = new Date()
    const year = now.getFullYear()
    const month = String(now.getMonth() + 1).padStart(2, '0')
    const dir = path.join(this.storageBaseDir, String(year), month)

    if (!existsSync(dir)) {
      await fs.mkdir(dir, { recursive: true })
    }

    return dir
  }

  /**
   * 生成缩略图文件名
   * 使用文件路径的哈希值作为文件名，避免路径冲突
   */
  private generateThumbnailName(filePath: string, type: ThumbnailType, format: string): string {
    const crypto = require('crypto')
    const hash = crypto.createHash('md5').update(filePath).digest('hex').substring(0, 16)
    const prefix = type === ThumbnailType.VIDEO ? `${hash}_video` : hash
    return `${prefix}.${format}`
  }

  /**
   * 检查 ffmpeg 是否可用
   */
  private async checkFfmpegAvailable(): Promise<boolean> {
    try {
      await execAsync('ffmpeg -version', { timeout: 5000 })
      return true
    } catch {
      return false
    }
  }

  /**
   * 获取缩略图 URL（相对路径）
   */
  private getThumbnailUrl(thumbnailPath: string): string {
    // 返回相对于项目根目录的路径
    const relativePath = path.relative(process.cwd(), thumbnailPath)
    return `/${relativePath.replace(/\\/g, '/')}`
  }

  /**
   * 格式化文件大小
   */
  private formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }
}

// 导出单例
export const thumbnailService = new ThumbnailService()
