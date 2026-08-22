/**
 * ResumeTemplate model - 简历模板
 *
 * Story: ENG-101 (Resume 模板系统)
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.1
 *
 * 用途：
 *   - 管理员预置模板（layout JSON + 缩略图）
 *   - 用户基于模板创建简历（前端读 layout 渲染表单）
 *
 * 字段设计：
 *   - layout: JSON 字段，结构由前端约定；后端不校验内部结构
 *   - isActive: 1启用 0禁用；禁用后前端隐藏但不影响已创建简历
 *   - createdBy: 创建者用户ID，便于审计
 */

import { Table, Column, DataType, Model, PrimaryKey } from 'sequelize-typescript'
import { v4 as uuidv4 } from 'uuid'

export interface ResumeTemplateAttributes {
  id: string
  name: string
  layout: Record<string, unknown> | null
  thumbnail: string | null
  description: string | null
  isActive: number
  createdBy: string | null
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

@Table({
  tableName: 'resume_template',
  paranoid: true,
  timestamps: true,
  indexes: [
    { fields: ['name'], name: 'idx_resume_template_name', unique: true },
    { fields: ['isActive'], name: 'idx_resume_template_isActive' }
  ]
})
export default class ResumeTemplate extends Model<ResumeTemplateAttributes> implements ResumeTemplateAttributes {
  @PrimaryKey
  @Column({
    type: DataType.CHAR(32),
    primaryKey: true,
    allowNull: false,
    defaultValue: () => uuidv4().replace(/-/g, '')
  })
  declare id: string

  @Column({ type: DataType.STRING(50), allowNull: false })
  declare name: string

  /** JSON 字段；layout 结构由前端约定 */
  @Column({ type: DataType.JSON, allowNull: true })
  declare layout: Record<string, unknown> | null

  @Column({ type: DataType.STRING(500), allowNull: true })
  declare thumbnail: string | null

  @Column({ type: DataType.STRING(200), allowNull: true })
  declare description: string | null

  @Column({ type: DataType.TINYINT, allowNull: false, defaultValue: 1 })
  declare isActive: number

  @Column({ type: DataType.CHAR(32), allowNull: true })
  declare createdBy: string | null

  declare createdAt: Date
  declare updatedAt: Date
  declare deletedAt: Date | null
}