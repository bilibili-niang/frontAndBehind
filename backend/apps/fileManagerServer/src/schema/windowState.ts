/**
 * @file 窗口状态模型
 * @description 持久化应用窗口的位置、尺寸和状态信息（最大化、全屏等），
 *              使 Electron 应用窗口在重启后恢复之前的状态。
 * @table window_state — 窗口状态表
 */
import { Column, DataType, Table } from 'sequelize-typescript';
import BaseModelBigInt from './baseModelBigInt';

@Table({
  tableName: 'window_state'
})
export default class WindowState extends BaseModelBigInt {
  /** 窗口宽度 */
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 1200,
  })
  declare width: number;

  /** 窗口高度 */
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 800,
  })
  declare height: number;

  /** 窗口 X 坐标 */
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 0,
  })
  declare x: number;

  /** 窗口 Y 坐标 */
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 0,
  })
  declare y: number;

  /** 是否最大化 */
  @Column({
    type: DataType.TINYINT,
    allowNull: false,
    defaultValue: 0,
  })
  declare isMaximized: number;

  /** 是否全屏 */
  @Column({
    type: DataType.TINYINT,
    allowNull: false,
    defaultValue: 0,
  })
  declare isFullscreen: number;
}
