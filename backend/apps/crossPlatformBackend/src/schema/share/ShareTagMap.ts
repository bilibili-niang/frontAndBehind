import { Column, CreatedAt, DataType, ForeignKey, Index, Model, Table, UpdatedAt } from 'sequelize-typescript'
import { v4 as uuidv4 } from 'uuid'
import ShareTag from './ShareTag'

/** 资源-标签关联（多对多；一条资源可挂多个标签） */
@Table({
  tableName: 'shareTagMap',
  timestamps: true,
  updatedAt: false,
  paranoid: false,
})
export default class ShareTagMap extends Model<ShareTagMap> {
  @Column({
    type: DataType.CHAR(32),
    primaryKey: true,
    allowNull: false,
    defaultValue: () => uuidv4().replace(/-/g, '')
  })
  declare id: string

  @Index({ unique: true, name: 'uk_share_tag_map_pair' })
  @ForeignKey(() => ShareTag)
  @Column({ type: DataType.CHAR(32), comment: '标签ID' })
  declare tagId: string

  @Index({ unique: true, name: 'uk_share_tag_map_pair' })
  @Index
  @Column({ type: DataType.CHAR(32), comment: '资源ID' })
  declare shareId: string

  @CreatedAt
  declare createdAt: Date
}
