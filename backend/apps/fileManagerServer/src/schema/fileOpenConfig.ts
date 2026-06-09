/**
 * @file 文件打开方式配置模型
 * @description 配置不同文件扩展名的默认打开方式（如内置编辑器或外部程序）。
 * @table file_open_config — 文件打开配置表
 */
import { Column, DataType, Table } from 'sequelize-typescript';
import BaseModelBigInt from './baseModelBigInt';

@Table({
  tableName: 'file_open_config'
})
export default class FileOpenConfig extends BaseModelBigInt {
  /** 文件扩展名（唯一） */
  @Column({
    type: DataType.STRING(50),
    field: 'extension',
    allowNull: false,
    unique: true
  })
  declare extension: string;

  /** 打开方式（如 "internal:editor" / 外部程序路径） */
  @Column({
    type: DataType.STRING(255),
    field: 'open_with',
    allowNull: true
  })
  declare openWith: string | null;
}
