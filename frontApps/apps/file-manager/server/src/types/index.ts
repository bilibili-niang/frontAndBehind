export interface FileRecord {
  id: string;
  name: string;
  path: string;
  extension: string;
  size: number;
  createdTime: number;
  modifiedTime: number;
  accessedTime: number;
  isHidden: boolean;
  isSystem: boolean;
}

export interface UsnChange {
  filePath: string;
  changeType: 'create' | 'delete' | 'modify' | 'rename';
  newFileName?: string;
  timestamp: number;
}

export interface SearchOptions {
  limit?: number;
  offset?: number;
  sortBy?: 'name' | 'size' | 'modifiedTime';
  sortOrder?: 'asc' | 'desc';
  extensions?: string[];
  minSize?: number;
  maxSize?: number;
}

export interface SearchResult {
  data: FileRecord[];
  total: number;
  time: number;
}

export interface IndexStatus {
  isIndexing: boolean;
  progress: number;
  currentFile: number;
  totalFiles: number;
  lastUpdated: number;
}

export interface IndexStats {
  totalFiles: number;
  totalSize: number;
  indexSize: number;
  extensionStats: Record<string, number>;
}

export interface ExcludeRule {
  id: number;
  pattern: string;
  ruleType: 'path' | 'directory' | 'file';
  isRegex: boolean;
  isEnabled: boolean;
  priority: number;
}

export interface QueryOptions {
  limit?: number;
  offset?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  filters?: Record<string, any>;
}

export interface PagedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}
