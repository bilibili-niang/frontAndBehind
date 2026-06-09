import WindowStateModel from '../../schema/windowState'

export class WindowStateSequelizeRepository {
  async get(): Promise<WindowStateModel | null> {
    return WindowStateModel.findByPk(1)
  }

  async save(data: Partial<Omit<WindowStateModel, 'id' | 'updated_at'>>): Promise<void> {
    const [instance, created] = await WindowStateModel.findOrCreate({
      where: { id: 1 },
      defaults: {
        ...data,
        id: 1
      }
    })
    if (!created) {
      await instance.update(data)
    }
  }
}

export const windowStateSequelizeRepo = new WindowStateSequelizeRepository()
