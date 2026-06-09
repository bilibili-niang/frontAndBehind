export interface IndexConfig {
  batchSize: number;
  flushInterval: number;
  maxMemoryFiles: number;
  enableUsnMonitoring: boolean;
  usnCheckInterval: number;
  defaultExcludeRules: string[];
  databasePath: string;
}

export const defaultConfig: IndexConfig = {
  batchSize: 1000,
  flushInterval: 5000,
  maxMemoryFiles: 1000000,
  enableUsnMonitoring: true,
  usnCheckInterval: 1000,
  defaultExcludeRules: [
    'node_modules',
    '.git',
    '.svn',
    'Thumbs.db',
    'System Volume Information',
    '$RECYCLE.BIN'
  ],
  databasePath: ''
};

export function getDatabasePath(): string {
  const isDev = !process.env.NODE_ENV || process.env.NODE_ENV === 'development';
  if (isDev) {
    return require('path').join(__dirname, '../../data/superutils.db');
  }
  const appDataPath = process.env.APPDATA || '/tmp';
  return require('path').join(appDataPath, 'super-utils', 'data', 'superutils.db');
}
