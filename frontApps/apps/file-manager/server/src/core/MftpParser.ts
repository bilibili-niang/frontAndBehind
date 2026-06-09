import { FileRecord } from '../types';
import fs from 'fs';
import path from 'path';

export class MftpParser {
  private excludeRules: string[] = [];

  setExcludeRules(rules: string[]): void {
    this.excludeRules = rules;
  }

  private shouldExclude(filePath: string): boolean {
    const normalizedPath = filePath.toLowerCase();
    return this.excludeRules.some(rule => normalizedPath.includes(rule.toLowerCase()));
  }

  async parseDrive(driveLetter: string): Promise<FileRecord[]> {
    const results: FileRecord[] = [];
    const rootPath = `${driveLetter}:/`;

    if (!fs.existsSync(rootPath)) {
      console.warn(`[MftpParser] Drive ${driveLetter}: not accessible`);
      return results;
    }

    try {
      await this.scanDirectory(rootPath, results);
    } catch (error) {
      console.error(`[MftpParser] Error scanning drive ${driveLetter}:`, error);
    }

    return results;
  }

  private async scanDirectory(dirPath: string, results: FileRecord[]): Promise<void> {
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);

      if (this.shouldExclude(fullPath)) {
        continue;
      }

      if (entry.isDirectory()) {
        await this.scanDirectory(fullPath, results);
      } else if (entry.isFile()) {
        try {
          const stats = await fs.promises.stat(fullPath);
          const record: FileRecord = {
            id: this.generateId(fullPath),
            name: entry.name,
            path: dirPath,
            extension: path.extname(entry.name).toLowerCase().replace('.', ''),
            size: stats.size,
            createdTime: stats.birthtime.getTime(),
            modifiedTime: stats.mtime.getTime(),
            accessedTime: stats.atime.getTime(),
            isHidden: entry.name.startsWith('.') || (stats.mode & 0o20000) !== 0,
            isSystem: (stats.mode & 0o4000) !== 0
          };
          results.push(record);
        } catch {
          continue;
        }
      }
    }
  }

  private generateId(filePath: string): string {
    return Buffer.from(filePath).toString('base64').replace(/[+/=]/g, '');
  }

  getDrives(): string[] {
    const drives: string[] = [];
    if (process.platform !== 'win32') {
      drives.push('/');
      return drives;
    }

    for (let code = 67; code <= 90; code++) {
      const letter = String.fromCharCode(code);
      const rootPath = `${letter}:/`;
      if (fs.existsSync(rootPath)) {
        drives.push(letter);
      }
    }

    if (fs.existsSync('C:/')) {
      const index = drives.indexOf('C');
      if (index > 0) {
        drives.splice(index, 1);
        drives.unshift('C');
      }
    }

    return drives;
  }
}
