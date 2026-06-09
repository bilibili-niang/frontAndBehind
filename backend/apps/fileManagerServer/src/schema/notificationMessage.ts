/**
 * @file 通知消息模型
 * @description 存储系统通知消息，支持消息类型标记和已读/未读状态管理。
 *              用于系统信息、更新提醒等推送场景。
 * @table notification_messages — 通知消息表
 */
import { Column, DataType, Table } from 'sequelize-typescript';
import BaseModelBigInt from './baseModelBigInt';

@Table({
  tableName: 'notification_messages',
  indexes: [
    { fields: ['is_read'], name: 'idx_notification_is_read' },
    { fields: ['category'], name: 'idx_notification_category' },
    { fields: ['created_at'], name: 'idx_notification_created_at' }
  ]
})
export default class NotificationMessage extends BaseModelBigInt {
  /** 通知分类 */
  @Column({
    type: DataType.STRING(100),
    field: 'category',
    allowNull: false
  })
  declare category: string;

  /** 通知级别（success / warning / error / info） */
  @Column({
    type: DataType.STRING(50),
    field: 'level',
    allowNull: false
  })
  declare level: string;

  /** 通知标题 */
  @Column({
    type: DataType.STRING(500),
    field: 'title',
    allowNull: false
  })
  declare title: string;

  /** 通知摘要 */
  @Column({
    type: DataType.TEXT,
    field: 'summary',
    allowNull: true
  })
  declare summary: string | null;

  /** 通知数据（JSON） */
  @Column({
    type: DataType.TEXT,
    field: 'payload_json',
    allowNull: true
  })
  declare payloadJson: string | null;

  /** 是否已读 */
  @Column({
    type: DataType.BOOLEAN,
    field: 'is_read',
    defaultValue: false
  })
  declare isRead: boolean;
}
