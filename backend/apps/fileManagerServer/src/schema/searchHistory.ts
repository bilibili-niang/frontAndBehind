/**
 * @file 搜索历史模型
 * @description 记录用户的文件搜索关键词和时间，用于搜索建议和历史回溯。
 * @table search_history — 搜索历史表
 */
import { Column, DataType, Table } from 'sequelize-typescript';
import BaseModelBigInt from './baseModelBigInt';

@Table({
  tableName: 'search_history',
  indexes: [
    { unique: true, fields: ['query', 'search_type'], name: 'uk_search_query_type' },
    { fields: ['query'], name: 'idx_search_history_query' },
    { fields: ['created_at'], name: 'idx_search_history_created_at' }
  ]
})
export default class SearchHistory extends BaseModelBigInt {
  /** 搜索关键词 */
  @Column({
    type: DataType.STRING(500),
    field: 'query',
    allowNull: false
  })
  declare query: string;

  /** 搜索类型（文件名 / 内容） */
  @Column({
    type: DataType.ENUM('filename', 'content'),
    field: 'search_type',
    allowNull: false,
    defaultValue: 'filename'
  })
  declare searchType: 'filename' | 'content';

  /** 结果数量 */
  @Column({
    type: DataType.INTEGER,
    field: 'result_count',
    allowNull: false,
    defaultValue: 0
  })
  declare resultCount: number;

  /** 搜索次数（同一关键词累计） */
  @Column({
    type: DataType.INTEGER,
    field: 'search_count',
    allowNull: false,
    defaultValue: 1
  })
  declare searchCount: number;

  /** 搜索时间 */
  @Column({
    type: DataType.DATE,
    field: 'searched_at',
    defaultValue: DataType.NOW
  })
  declare searchedAt: Date;
}
