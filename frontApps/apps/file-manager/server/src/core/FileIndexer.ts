import { FileRecord, UsnChange, IndexStatus } from '../types';
import { MftpParser } from './MftpParser';
import { UsnMonitor } from './UsnMonitor';
import { MemoryIndex } from './MemoryIndex';
import { FileRepository } from '../repository/FileRepository';
import { ExcludeRuleRepository } from '../repository/ExcludeRuleRepository';
import { defaultConfig } from '../config/indexConfig';
import fs from 'fs';
import path from 'path';

export class FileIndexer {
  private mftpParser: MftpParser;
  private usnMonitor: UsnMonitor;
  private memoryIndex: MemoryIndex;
  private fileRepository: FileRepository;
  private excludeRuleRepository: ExcludeRuleRepository;
  private isIndexing: boolean = false;
  private currentFile: number = 0;
  private totalFiles: number = 0;
  private batchSize: number = defaultConfig.batchSize;
  private flushInterval: number = defaultConfig.flushInterval;
  private pendingFiles: FileRecord[] = [];
  private flushTimeout: NodeJS.Timer | null = null;

  constructor() {
    this.mftpParser = new MftpParser();
    this.usnMonitor = new UsnMonitor();
    this.memoryIndex = new MemoryIndex();
    this.fileRepository = new FileRepository();
    this.excludeRuleRepository = new ExcludeRuleRepository();

    this.setupUsnListener();
  }

  private setupUsnListener(): void {
    setInterval(async () => {
      if (!this.isIndexing) {
        const changes = this.usnMonitor.getChanges();
        if (changes.length > 0) {
          await this.processUsnChanges(changes);
        }
      }
    }, defaultConfig.usnCheckInterval);
  }

  async index(drives: string[]): Promise<void> {
    if (this.isIndexing) {
      throw new Error('Indexing already in progress');
    }

    this.isIndexing = true;
    this.currentFile = 0;
    this.totalFiles = 0;
    this.pendingFiles = [];

    try {
      await this.loadExcludeRules();

      const allFiles: FileRecord[] = [];
      for (const drive of drives) {
        console.log(`[FileIndexer] Indexing drive: ${drive}`);
        const files = await this.mftpParser.parseDrive(drive);
        allFiles.push(...files);
        console.log(`[FileIndexer] Found ${files.length} files on ${drive}`);
      }

      this.totalFiles = allFiles.length;
      console.log(`[FileIndexer] Total files to index: ${this.totalFiles}`);

      for (let i = 0; i < allFiles.length && this.isIndexing; i += this.batchSize) {
        const batch = allFiles.slice(i, i + this.batchSize);
        await this.processBatch(batch);
        this.currentFile += batch.length;
        console.log(`[FileIndexer] Progress: ${this.currentFile}/${this.totalFiles}`);
      }

      await this.flushPendingFiles();

      drives.forEach(drive => {
        this.usnMonitor.startMonitoring(drive);
      });

      console.log('[FileIndexer] Indexing complete');
    } finally {
      this.isIndexing = false;
    }
  }

  async update(): Promise<void> {
    const changes = this.usnMonitor.getChanges();
    if (changes.length > 0) {
      await this.processUsnChanges(changes);
    }
  }

  stop(): void {
    console.log('[FileIndexer] Stopping indexing...');
    this.isIndexing = false;
    this.usnMonitor.stopMonitoring();
    if (this.flushTimeout) {
      clearTimeout(this.flushTimeout);
      this.flushTimeout = null;
    }
  }

  getStatus(): IndexStatus {
    const stats = this.memoryIndex.getStats();
    return {
      isIndexing: this.isIndexing,
      progress: this.totalFiles > 0 ? this.currentFile / this.totalFiles : 0,
      currentFile: this.currentFile,
      totalFiles: this.totalFiles,
      lastUpdated: Date.now()
    };
  }

  async clear(): Promise<void> {
    this.memoryIndex.clear();
    await this.fileRepository.clear();
    this.usnMonitor.stopMonitoring();
  }

  search(query: string, options?: any): FileRecord[] {
    return this.memoryIndex.search(query, options);
  }

  getStats() {
    return this.memoryIndex.getStats();
  }

  private async loadExcludeRules(): Promise<void> {
    const rules = await this.excludeRuleRepository.getEnabled();
    const rulePatterns = rules.map(r => r.pattern);
    this.mftpParser.setExcludeRules(rulePatterns);
    this.memoryIndex.setExcludeRules(rulePatterns);
    console.log(`[FileIndexer] Loaded ${rules.length} exclude rules`);
  }

  private async processBatch(files: FileRecord[]): Promise<void> {
    this.memoryIndex.addBatch(files);
    this.pendingFiles.push(...files);

    if (this.pendingFiles.length >= this.batchSize) {
      await this.flushPendingFiles();
    } else if (!this.flushTimeout) {
      this.flushTimeout = setTimeout(() => {
        this.flushPendingFiles();
      }, this.flushInterval);
    }
  }

  private async flushPendingFiles(): Promise<void> {
    if (this.pendingFiles.length === 0) return;

    console.log(`[FileIndexer] Flushing ${this.pendingFiles.length} files to database`);
    await this.fileRepository.insertBatch(this.pendingFiles);
    this.pendingFiles = [];

    if (this.flushTimeout) {
      clearTimeout(this.flushTimeout);
      this.flushTimeout = null;
    }
  }

  private async processUsnChanges(changes: UsnChange[]): Promise<void> {
    console.log(`[FileIndexer] Processing ${changes.length} USN changes`);

    const toAdd: FileRecord[] = [];
    const toRemove: string[] = [];

    for (const change of changes) {
      switch (change.changeType) {
        case 'create':
          const newFile = await this.createFileRecord(change.filePath);
          if (newFile) {
            toAdd.push(newFile);
          }
          break;
        case 'delete':
          toRemove.push(change.filePath);
          break;
        case 'modify':
          const modifiedFile = await this.createFileRecord(change.filePath);
          if (modifiedFile) {
            this.memoryIndex.update(modifiedFile);
            toAdd.push(modifiedFile);
          }
          break;
        case 'rename':
          toRemove.push(change.filePath);
          if (change.newFileName) {
            const renamedFile = await this.createFileRecord(change.newFileName);
            if (renamedFile) {
              toAdd.push(renamedFile);
            }
          }
          break;
      }
    }

    if (toRemove.length > 0) {
      for (const filePath of toRemove) {
        this.memoryIndex.removeByPath(filePath);
      }
    }

    if (toAdd.length > 0) {
      this.memoryIndex.addBatch(toAdd);
      await this.fileRepository.insertBatch(toAdd);
    }
  }

  private async createFileRecord(filePath: string): Promise<FileRecord | null> {
    try {
      const stats = await fs.promises.stat(filePath);
      if (!stats.isFile()) return null;

      const dirPath = path.dirname(filePath);
      const fileName = path.basename(filePath);

      return {
        id: this.generateId(filePath),
        name: fileName,
        path: dirPath,
        extension: path.extname(fileName).toLowerCase().replace('.', ''),
        size: stats.size,
        createdTime: stats.birthtime.getTime(),
        modifiedTime: stats.mtime.getTime(),
        accessedTime: stats.atime.getTime(),
        isHidden: fileName.startsWith('.') || (stats.mode & 0o20000) !== 0,
        isSystem: (stats.mode & 0o4000) !== 0
      };
    } catch {
      return null;
    }
  }

  private generateId(filePath: string): string {
    return Buffer.from(filePath).toString('base64').replace(/[+/=]/g, '');
  }

  async loadFromDatabase(): Promise<void> {
    console.log('[FileIndexer] Loading files from database...');
    const files = await this.fileRepository.loadAll();
    this.memoryIndex.addBatch(files);
    console.log(`[FileIndexer] Loaded ${files.length} files from database`);
  }
}
