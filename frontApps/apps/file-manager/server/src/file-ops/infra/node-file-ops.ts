import fs from 'fs-extra';
import path from 'path';
import type { IFileOps } from '../domain/file-ops.interface';
import { FileOpsError } from '../domain/file-ops.errors';

export class NodeFileOps implements IFileOps {
  async access(filePath: string): Promise<void> {
    try {
      await fs.access(filePath);
    } catch (error: any) {
      if (error?.code === 'ENOENT') {
        throw new FileOpsError('FILE_NOT_FOUND', '文件不存在', error);
      }
      if (error?.code === 'EACCES' || error?.code === 'EPERM') {
        throw new FileOpsError('PERMISSION_DENIED', '没有访问文件权限', error);
      }
      throw new FileOpsError('UNKNOWN', '文件访问失败', error);
    }
  }

  async ensureDir(dirPath: string): Promise<void> {
    try {
      await fs.ensureDir(dirPath);
    } catch (error: any) {
      if (error?.code === 'EACCES' || error?.code === 'EPERM') {
        throw new FileOpsError('PERMISSION_DENIED', '没有创建目录权限', error);
      }
      throw new FileOpsError('UNKNOWN', '创建目录失败', error);
    }
  }

  async listDirectories(parent: string): Promise<Array<{ name: string; fullPath: string }>> {
    try {
      const dirents = await fs.readdir(parent, { withFileTypes: true });
      return dirents
        .filter((entry) => entry.isDirectory())
        .map((entry) => ({
          name: entry.name,
          fullPath: path.join(parent, entry.name)
        }));
    } catch (error: any) {
      if (error?.code === 'ENOENT') {
        throw new FileOpsError('FILE_NOT_FOUND', '目录不存在', error);
      }
      if (error?.code === 'EACCES' || error?.code === 'EPERM') {
        throw new FileOpsError('PERMISSION_DENIED', '没有访问目录权限', error);
      }
      throw new FileOpsError('UNKNOWN', '读取目录失败', error);
    }
  }

  async findFirstExistingPath(candidates: string[]): Promise<string | null> {
    for (const candidate of candidates) {
      try {
        await fs.access(candidate);
        return candidate;
      } catch {
        // continue
      }
    }
    return null;
  }

  async stat(filePath: string): Promise<{ size: number; mtime: Date; atime: Date; birthtime: Date }> {
    try {
      const result = await fs.stat(filePath);
      return {
        size: result.size,
        mtime: result.mtime,
        atime: result.atime,
        birthtime: result.birthtime
      };
    } catch (error: any) {
      if (error?.code === 'ENOENT') {
        throw new FileOpsError('FILE_NOT_FOUND', '文件不存在', error);
      }
      if (error?.code === 'EACCES' || error?.code === 'EPERM') {
        throw new FileOpsError('PERMISSION_DENIED', '没有访问文件权限', error);
      }
      throw new FileOpsError('UNKNOWN', '读取文件信息失败', error);
    }
  }

  async readText(filePath: string): Promise<string> {
    try {
      return await fs.readFile(filePath, 'utf-8');
    } catch (error: any) {
      if (error?.code === 'ENOENT') {
        throw new FileOpsError('FILE_NOT_FOUND', '文件不存在', error);
      }
      throw new FileOpsError('UNKNOWN', '读取文件失败', error);
    }
  }

  async writeText(filePath: string, content: string): Promise<void> {
    try {
      await fs.writeFile(filePath, content, 'utf-8');
    } catch (error: any) {
      if (error?.code === 'EACCES' || error?.code === 'EPERM') {
        throw new FileOpsError('PERMISSION_DENIED', '没有写入文件权限', error);
      }
      throw new FileOpsError('UNKNOWN', '写入文件失败', error);
    }
  }

  async readBuffer(filePath: string): Promise<Buffer> {
    try {
      return await fs.readFile(filePath);
    } catch (error: any) {
      if (error?.code === 'ENOENT') {
        throw new FileOpsError('FILE_NOT_FOUND', '文件不存在', error);
      }
      throw new FileOpsError('UNKNOWN', '读取文件失败', error);
    }
  }

  async moveWithConflictFallback(sourcePath: string, targetRoot: string, filename: string): Promise<{ targetPath: string; finalFilename: string }> {
    const ext = path.extname(filename);
    const baseName = path.basename(filename, ext);
    let targetPath = path.join(targetRoot, filename);
    let finalFilename = filename;

    try {
      await fs.access(targetPath);
      const timestamp = new Date().toISOString().replace(/[.:]/g, '-');
      const randomSuffix = Math.random().toString(36).slice(2, 8);
      finalFilename = `${baseName}_${timestamp}_${randomSuffix}${ext}`;
      targetPath = path.join(targetRoot, finalFilename);
    } catch {
      // no-op
    }

    try {
      await fs.move(sourcePath, targetPath, { overwrite: false });
    } catch (error: any) {
      if (error?.code === 'EEXIST') {
        throw new FileOpsError('TARGET_CONFLICT', '目标文件冲突', error);
      }
      if (error?.code === 'EACCES' || error?.code === 'EPERM') {
        throw new FileOpsError('PERMISSION_DENIED', '没有移动文件权限', error);
      }
      throw new FileOpsError('UNKNOWN', '移动文件失败', error);
    }

    return { targetPath, finalFilename };
  }
}
