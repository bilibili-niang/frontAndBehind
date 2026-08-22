/**
 * ResumeVersion model - 简历版本快照
 *
 * Story: ENG-102
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.2
 *
 * 设计：
 *   - 每次 updateResume 事务内插入一条快照
 *   - version 字段为该 resume 的自增版本号（从 1 开始）
 *   - 复合唯一索引 (resumeId, version) 防止并发重复
 *   - 保留最近 10 份（Service 层裁剪，物理删除多余）
 */

import { Table, Column, DataType, Model, PrimaryKey } from 'sequelize-typescript'
import { v4 as uuidv4 } from 'uuid'

export interface ResumeVersionAttributes {
  id: string
  resumeId: string
  snapshot: Record<string, unknown>
  version: number
  operatorId: string | null
  changeNote: string | null
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

@Table({
  tableName: 'resume_version',
  paranoid: true,
  timestamps: true,
  indexes: [
    { fields: ['resumeId'], name: 'idx_resume_version_resumeId' },
    { fields: ['resumeId', 'version'], name: 'idx_resume_version_resumeId_version', unique: true }
  ]
})
export default class ResumeVersion extends Model<ResumeVersionAttributes> implements ResumeVersionAttributes {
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

  @Column({ type: DataType.JSON, allowNull: false })
  declare snapshot: Record<string, unknown>

  @Column({ type: DataType.INTEGER.UNSIGNED, allowNull: false })
  declare version: number

  @Column({ type: DataType.CHAR(32), allowNull: true })
  declare operatorId: string | null

  @Column({ type: DataType.STRING(200), allowNull: true })
  declare changeNote: string | null

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null
}