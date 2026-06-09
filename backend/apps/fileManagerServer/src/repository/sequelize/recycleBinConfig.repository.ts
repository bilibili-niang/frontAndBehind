import RecycleBinConfigModel from '../../schema/recycleBinConfig'

export class RecycleBinConfigSequelizeRepository {
  async get(): Promise<any | null> {
    return RecycleBinConfigModel.findOne()
  }

  async save(path: string): Promise<void> {
    const [instance, created] = await RecycleBinConfigModel.findOrCreate({
      where: { id: 1 },
      defaults: { path }
    })
    if (!created) {
      await instance.update({ path })
    }
  }
}

export const recycleBinConfigSequelizeRepo = new RecycleBinConfigSequelizeRepository()
