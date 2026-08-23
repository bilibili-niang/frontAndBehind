/**
 * ResumeAttachment model - 简历附件
 *
 * Story: ENG-103
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.3
 *
 * 设计：
 *   - 文件存到本地 upload/resume/ 目录（不接 OSS）
 *   - 单文件 5MB 上限（Service 层校验）
 *   - mime 白名单：pdf / jpg / png
 */

import { Table, Column, DataType, Model, PrimaryKey } from 'sequelize-typescript'
import { v4 as uuidv4 } from 'uuid'

export interface ResumeAttachmentAttributes {
  id: string
  resumeId: string
  fileName: string
  fileUrl: string
  mimeType: string
  size: number
  uploadedBy: string
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

@Table({
  tableName: 'resume_attachment',
  paranoid: true,
  timestamps: true,
  indexes: [
    { fields: ['resumeId'], name: 'idx_resume_attachment_resumeId' }
  ]
})
export default class ResumeAttachment extends Model<ResumeAttachmentAttributes> implements ResumeAttachmentAttributes {
  @PrimaryKey
  @Column({
    type: DataType.CHAR(32),
    primaryKey: true,
    allowNull: false,
    defaultValue: () => uuidv4().replace(/-/g, '')
  })
  declare id: string

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare resumeId: string

  @Column({ type: DataType.STRING(200), allowNull: false })
  declare fileName: string

  @Column({ type: DataType.STRING(500), allowNull: false })
  declare fileUrl: string

  @Column({ type: DataType.STRING(50), allowNull: false })
  declare mimeType: string

  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false })
  declare size: number

  @Column({ type: DataType.CHAR(32), allowNull: false })
  declare uploadedBy: string

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null
}