/**
 * @file 回收站配置模型
 * @description 存储回收站路径配置。
 * @table recycle_bin_config — 回收站配置表
 */
import { Column, DataType, Table } from 'sequelize-typescript';
import BaseModelBigInt from './baseModelBigInt';

@Table({
  tableName: 'recycle_bin_config'
})
export default class RecycleBinConfig extends BaseModelBigInt {
  /** 回收站路径 */
  @Column({
    type: DataType.STRING(1024),
    field: 'path',
    allowNull: false,
    defaultValue: ''
  })
  declare path: string;
}
