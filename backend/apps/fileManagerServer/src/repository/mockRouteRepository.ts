import { DatabaseService } from '../services/databaseService';

export interface MockRoute {
  id: number;
  method: string;
  path: string;
  response: any;
  created_at: string;
  updated_at: string;
}

export class MockRouteRepository {
  constructor(private readonly db: DatabaseService) {}

  async findAll(): Promise<MockRoute[]> {
    return this.db.getMockRoutes();
  }

  async create(route: {
    method: string;
    path: string;
    response?: any;
  }): Promise<any> {
    return this.db.addMockRoute(route.method, route.path, route.response);
  }

  async updateByOldKey(
    oldMethod: string,
    oldPath: string,
    updates: {
      method?: string;
      path?: string;
      response?: any;
    }
  ): Promise<void> {
    await this.db.updateMockRoute(
      oldMethod,
      oldPath,
      updates.method || oldMethod,
      updates.path || oldPath,
      updates.response
    );
  }

  async deleteByKey(method: string, path: string): Promise<void> {
    await this.db.deleteMockRoute(method, path);
  }
}
