import { Op, WhereOptions } from 'sequelize'
import Menu from '@/schema/menu'
import { BaseRepository } from './BaseRepository'

/**
 * 查找菜单条件
 */
export interface FindMenuCriteria {
  name?: string
  status?: number
  parentId?: string | null
}

/**
 * 菜单 Repository
 * 负责菜单相关的数据访问
 */
export class MenuRepository extends BaseRepository<Menu> {
  constructor() {
    super(Menu)
  }

  /**
   * 根据权限标识列表查询启用中的菜单
   * @param perms 权限标识列表
   * @returns 菜单列表
   */
  async findByPermissions(perms: string[]): Promise<Menu[]> {
    return await this.model.findAll({
      where: {
        permission: { [Op.in]: perms },
        status: 1
      },
      order: [['sort', 'ASC']]
    })
  }

  /**
   * 查询所有启用中的菜单
   * @returns 菜单列表
   */
  async findAllActive(): Promise<Menu[]> {
    return await this.model.findAll({
      where: { status: 1 },
      order: [['sort', 'ASC']]
    })
  }

  /**
   * 查询所有菜单
   * @returns 菜单列表
   */
  async findAll(): Promise<Menu[]> {
    return await this.model.findAll({
      order: [['sort', 'ASC']]
    })
  }

  /**
   * 根据条件分页查询菜单
   * @param criteria 查询条件
   * @param current 当前页
   * @param size 每页大小
   * @returns 分页结果
   */
  async findByCriteria(criteria: FindMenuCriteria, current: number, size: number) {
    const where: WhereOptions = {}

    if (criteria.name) {
      where.name = { [Op.like]: `%${criteria.name}%` }
    }

    if (criteria.status !== undefined) {
      where.status = criteria.status
    }

    if (criteria.parentId !== undefined) {
      where.parentId = criteria.parentId
    }

    return await this.paginate(
      { current, size },
      { where, order: [['sort', 'ASC']] }
    )
  }

  /**
   * 根据名称查找菜单
   * @param name 菜单名称
   * @returns 菜单实例或 null
   */
  async findByName(name: string): Promise<Menu | null> {
    return await this.model.findOne({ where: { name } })
  }
}

export const menuRepository = new MenuRepository()
