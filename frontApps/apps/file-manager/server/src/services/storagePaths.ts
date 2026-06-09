import path from 'path';

export function getServerDataDir(): string {
  const isDev = !process.env.NODE_ENV || process.env.NODE_ENV === 'development';
  if (isDev) {
    return path.join(__dirname, '../data');
  }

  const appDataPath = process.env.APPDATA || '/tmp';
  return path.join(appDataPath, 'super-utils', 'data');
}

export function getDatabasePath(): string {
  return path.join(getServerDataDir(), 'superutils.db');
}

