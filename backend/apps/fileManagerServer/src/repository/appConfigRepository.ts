import { DatabaseService } from '../services/databaseService';

export class AppConfigRepository {
  constructor(private readonly db: DatabaseService) {}

  getWindowState() {
    return this.db.getWindowState();
  }

  saveWindowState(payload: {
    width?: number;
    height?: number;
    x?: number;
    y?: number;
    is_maximized?: boolean;
    is_fullscreen?: boolean;
  }) {
    return this.db.saveWindowState(payload);
  }

  getByKey<T = any>(key: string) {
    return this.db.getAppConfigByKey<T>(key);
  }

  saveByKey(key: string, value: any) {
    return this.db.saveAppConfigByKey(key, value);
  }

  deleteByKey(key: string) {
    return this.db.deleteAppConfigByKey(key);
  }
}
