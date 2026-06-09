export interface IFileOps {
  access(filePath: string): Promise<void>;
  ensureDir(dirPath: string): Promise<void>;
  listDirectories(parent: string): Promise<Array<{ name: string; fullPath: string }>>;
  findFirstExistingPath(candidates: string[]): Promise<string | null>;
  stat(filePath: string): Promise<{ size: number; mtime: Date; atime: Date; birthtime: Date }>;
  readText(filePath: string): Promise<string>;
  writeText(filePath: string, content: string): Promise<void>;
  readBuffer(filePath: string): Promise<Buffer>;
  moveWithConflictFallback(sourcePath: string, targetRoot: string, filename: string): Promise<{ targetPath: string; finalFilename: string }>;
}
