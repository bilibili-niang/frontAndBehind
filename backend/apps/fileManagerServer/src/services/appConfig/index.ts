import { AppConfigRepository } from '../../repository/appConfigRepository'

export class AppConfigDomainService {
  constructor(private readonly repo: AppConfigRepository) {
  }

  getWindowState() {
    return this.repo.getWindowState()
  }

  saveWindowState(payload: {
    width?: number;
    height?: number;
    x?: number;
    y?: number;
    is_maximized?: boolean;
    is_fullscreen?: boolean;
  }) {
    return this.repo.saveWindowState(payload)
  }

  getFileSearchExtraSettings(key: string) {
    return this.repo.getByKey(key)
  }

  saveFileSearchExtraSettings(key: string, settings: any) {
    return this.repo.saveByKey(key, settings || {})
  }

  deleteFileSearchExtraSettings(key: string) {
    return this.repo.deleteByKey(key)
  }
}
