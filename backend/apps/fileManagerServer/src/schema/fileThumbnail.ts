/**
 * @file 文件缩略图模型
 * @description 存储图片和视频文件的缩略图信息，包括缩略图路径、尺寸、文件大小等。
 *              支持图片(jpg/png/gif/webp等)和视频(mp4/avi/mkv等)的缩略图存储。
 *              使用 file_path 直接关联文件路径，不再依赖 files 表的自增 ID。
 * @table file_thumbnails — 文件缩略图表
 */
import {
  Column,
  DataType,
  Table,
} from 'sequelize-typescript'
import BaseModelBigInt from './baseModelBigInt'

/** 缩略图类型枚举 */
export enum ThumbnailType {
  IMAGE = 'image',
  VIDEO = 'video'
}

/** 缩略图格式枚举 */
export enum ThumbnailFormat {
  WEBP = 'webp',
  JPEG = 'jpeg',
  PNG = 'png'
}

@Table({
  tableName: 'file_thumbnails',
  indexes: [
    { fields: ['file_path'], unique: true, name: 'idx_file_thumbnails_path' },
    { fields: ['thumbnail_type'], name: 'idx_file_thumbnails_type' },
    { fields: ['created_at'], name: 'idx_file_thumbnails_created_at' }
  ]
})
export default class FileThumbnail extends BaseModelBigInt {
  /** 完整文件路径（唯一索引） */
  @Column({
    type: DataType.STRING(1024),
    field: 'file_path',
    allowNull: false,
  })
  declare filePath: string

  /** 缩略图文件路径 */
  @Column({
    type: DataType.STRING(512),
    field: 'thumbnail_path',
    allowNull: false,
  })
  declare thumbnailPath: string

  /** 缩略图类型：image | video */
  @Column({
    type: DataType.ENUM(ThumbnailType.IMAGE, ThumbnailType.VIDEO),
    field: 'thumbnail_type',
    allowNull: false,
  })
  declare thumbnailType: ThumbnailType

  /** 缩略图宽度（像素） */
  @Column({
    type: DataType.INTEGER.UNSIGNED,
    field: 'width',
    allowNull: false,
    defaultValue: 200,
  })
  declare width: number

  /** 缩略图高度（像素） */
  @Column({
    type: DataType.INTEGER.UNSIGNED,
    field: 'height',
    allowNull: false,
    defaultValue: 200,
  })
  declare height: number

  /** 缩略图文件大小（字节） */
  @Column({
    type: DataType.INTEGER.UNSIGNED,
    field: 'file_size',
    allowNull: false,
    defaultValue: 0,
  })
  declare fileSize: number

  /** 缩略图格式：webp | jpeg | png */
  @Column({
    type: DataType.ENUM(ThumbnailFormat.WEBP, ThumbnailFormat.JPEG, ThumbnailFormat.PNG),
    field: 'format',
    allowNull: false,
    defaultValue: ThumbnailFormat.WEBP,
  })
  declare format: ThumbnailFormat

  /** 原始文件大小（字节） */
  @Column({
    type: DataType.BIGINT.UNSIGNED,
    field: 'original_size',
    allowNull: false,
    defaultValue: 0,
  })
  declare originalSize: bigint
}
