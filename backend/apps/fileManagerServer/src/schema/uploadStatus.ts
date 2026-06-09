/**
 * @file 分片上传状态实体
 * @description 记录大文件分片上传的状态，用于断点续传、合并校验与过期清理。
 * @table upload_status
 */
import {
  Column,
  DataType,
  Table,
} from 'sequelize-typescript'
import BaseModelBigInt from './baseModelBigInt'

@Table({
  tableName: 'upload_status',
  timestamps: true,
  indexes: [
    { fields: ['file_id'], name: 'idx_upload_status_file_id', unique: true },
    { fields: ['status'], name: 'idx_upload_status_status' },
    { fields: ['updated_at'], name: 'idx_upload_status_updated_at' }
  ]
})
export default class UploadStatus extends BaseModelBigInt {
  @Column({
    type: DataType.STRING(128),
    field: 'file_id',
    allowNull: false,
    unique: true,
  })
  declare fileId: string

  @Column({
    type: DataType.STRING(255),
    field: 'file_name',
    allowNull: false,
  })
  declare fileName: string

  @Column({
    type: DataType.BIGINT.UNSIGNED,
    field: 'file_size',
    allowNull: false,
    defaultValue: 0,
  })
  declare fileSize: number

  @Column({
    type: DataType.INTEGER.UNSIGNED,
    field: 'chunks',
    allowNull: false,
    defaultValue: 0,
  })
  declare chunks: number

  @Column({
    type: DataType.TEXT('long'),
    field: 'uploaded_chunks',
    allowNull: false,
  })
  declare uploadedChunks: string

  @Column({
    type: DataType.ENUM('uploading', 'paused', 'completed', 'expired', 'cancelled'),
    field: 'status',
    allowNull: false,
    defaultValue: 'uploading',
  })
  declare status: 'uploading' | 'paused' | 'completed' | 'expired' | 'cancelled'

  @Column({
    type: DataType.STRING(128),
    field: 'file_hash',
    allowNull: true,
  })
  declare fileHash: string | null

  @Column({
    type: DataType.STRING(128),
    field: 'mime_type',
    allowNull: true,
  })
  declare mimeType: string | null

  @Column({
    type: DataType.INTEGER.UNSIGNED,
    field: 'chunk_size',
    allowNull: true,
  })
  declare chunkSize: number | null
}
