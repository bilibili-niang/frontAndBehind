import { Table, Column, DataType } from 'sequelize-typescript'
import BaseModelBigInt from './baseModelBigInt'

/**
 * Mock 路由模型
 * @table mock_routes
 */
@Table({
  tableName: 'mock_routes',
  indexes: [
    { unique: true, fields: ['path', 'method'], name: 'uk_mock_path_method' },
    { fields: ['path'], name: 'idx_mock_routes_path' },
    { fields: ['method'], name: 'idx_mock_routes_method' }
  ]
})
export default class MockRoute extends BaseModelBigInt {
  /** HTTP 方法 */
  @Column({ type: DataType.STRING(16), allowNull: false })
  declare method: string

  /** 路由路径 */
  @Column({ type: DataType.STRING(500), allowNull: false })
  declare path: string

  /** 响应内容（JSON 字符串） */
  @Column({ type: DataType.TEXT('long'), allowNull: false })
  declare response: string
}
