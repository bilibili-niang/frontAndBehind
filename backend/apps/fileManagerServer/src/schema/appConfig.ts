/**
 * @file 应用配置模型
 * @description 通用键值对存储，用于保存应用级别的配置项（如主题、语言、偏好设置等）。
 * @table app_config — 应用配置表
 */
import { Column, DataType, Table } from 'sequelize-typescript';
import BaseModelBigInt from './baseModelBigInt';

@Table({
  tableName: 'app_config'
})
export default class AppConfig extends BaseModelBigInt {
  /** 配置键名（唯一） */
  @Column({
    type: DataType.STRING(100),
    field: 'config_key',
    allowNull: false,
    unique: true
  })
  declare configKey: string;

  /** 配置值（TEXT 存储） */
  @Column({
    type: DataType.TEXT,
    field: 'config_value',
    allowNull: true
  })
  declare configValue: string | null;

  /** 配置项描述 */
  @Column({
    type: DataType.STRING(255),
    field: 'description',
    allowNull: true
  })
  declare description: string | null;
}
