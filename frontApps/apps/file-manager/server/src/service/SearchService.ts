import { FileRecord, SearchOptions, SearchResult } from '../types';
import { FileIndexer } from '../core/FileIndexer';

export class SearchService {
  private fileIndexer: FileIndexer;

  constructor(fileIndexer?: FileIndexer) {
    this.fileIndexer = fileIndexer || new FileIndexer();
  }

  search(query: string, options?: SearchOptions): SearchResult {
    const startTime = Date.now();
    const results = this.fileIndexer.search(query, options);
    const elapsed = Date.now() - startTime;

    return {
      data: results,
      total: results.length,
      time: elapsed
    };
  }

  getStats() {
    return this.fileIndexer.getStats();
  }

  getById(id: string): FileRecord | undefined {
    return this.fileIndexer.search('').find(f => f.id === id);
  }

  getByExtension(extension: string): FileRecord[] {
    return this.fileIndexer.search('', { extensions: [extension] });
  }
}

export const searchService = new SearchService();
