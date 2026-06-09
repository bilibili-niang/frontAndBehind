import { DatabaseService } from '../services/databaseService';

export interface ApiDoc {
  id: number;
  name: string;
  source_file: string;
  openapi_data: string;
  created_at: string;
  updated_at: string;
}

export class ApiDocRepository {
  constructor(private readonly db: DatabaseService) {}

  async findAll(): Promise<ApiDoc[]> {
    return this.db.getApiDocs();
  }

  async findById(id: number): Promise<ApiDoc | null> {
    return this.db.getApiDocById(id);
  }

  async create(doc: {
    name: string;
    source_file?: string;
    openapi_data?: string;
  }): Promise<any> {
    return this.db.addApiDoc({
      name: doc.name,
      source_file: doc.source_file || '',
      openapi_data: doc.openapi_data || '{}'
    });
  }

  async update(id: number, updates: {
    name?: string;
    source_file?: string;
    openapi_data?: string;
  }): Promise<number> {
    return this.db.updateApiDoc(id, updates);
  }

  async deleteOne(id: number): Promise<number> {
    return this.db.deleteApiDoc(id);
  }
}
