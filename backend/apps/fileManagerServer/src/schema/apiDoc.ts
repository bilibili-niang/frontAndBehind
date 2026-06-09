import { Table, Column, DataType } from 'sequelize-typescript'
import BaseModelBigInt from './baseModelBigInt'

/**
 * API 文档模型
 * @table api_docs
 */
@Table({
  tableName: 'api_docs',
})
export default class ApiDoc extends BaseModelBigInt {
  /** 文档名称 */
  @Column({ type: DataType.STRING(255), allowNull: false })
  declare name: string

  /** 源文件路径 */
  @Column({ type: DataType.STRING(1024), allowNull: false, defaultValue: '' })
  declare source_file: string

  /** OpenAPI 数据（JSON 字符串） */
  @Column({ type: DataType.TEXT('long'), allowNull: true })
  declare openapi_data: string | null
}
