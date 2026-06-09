import { DatabaseService } from '../services/databaseService';

export interface SearchHistoryItem {
  id: number;
  query: string;
  search_type: string;
  result_count: number;
  created_at: string;
}

export class SearchHistoryRepository {
  constructor(private readonly db: DatabaseService) {}

  async save(query: string, searchType: string, resultCount: number): Promise<void> {
    await this.db.saveSearchHistory(query, searchType, resultCount);
  }

  async findMany(limit: number = 20, type?: string): Promise<SearchHistoryItem[]> {
    return this.db.getSearchHistory(limit, type);
  }

  async deleteOne(id: number): Promise<number> {
    return this.db.deleteSearchHistory(id);
  }

  async clearAll(): Promise<void> {
    await this.db.clearSearchHistory();
  }

  async suggest(keyword: string, limit: number = 10): Promise<string[]> {
    return this.db.getSearchSuggestions(keyword, limit);
  }
}
