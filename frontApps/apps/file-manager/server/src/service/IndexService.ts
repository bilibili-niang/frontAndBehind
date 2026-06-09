import { IndexStatus, IndexStats } from '../types';
import { FileIndexer } from '../core/FileIndexer';
import { MftpParser } from '../core/MftpParser';
import { ExcludeRuleRepository } from '../repository/ExcludeRuleRepository';
import { defaultConfig } from '../config/indexConfig';

export class IndexService {
  private fileIndexer: FileIndexer;
  private mftpParser: MftpParser;
  private excludeRuleRepository: ExcludeRuleRepository;

  constructor() {
    this.fileIndexer = new FileIndexer();
    this.mftpParser = new MftpParser();
    this.excludeRuleRepository = new ExcludeRuleRepository();
  }

  async startIndex(drives: string[]): Promise<void> {
    await this.excludeRuleRepository.addDefaultRules(defaultConfig.defaultExcludeRules);
    await this.fileIndexer.index(drives);
  }

  async updateIndex(): Promise<void> {
    await this.fileIndexer.update();
  }

  stopIndex(): void {
    this.fileIndexer.stop();
  }

  getStatus(): IndexStatus {
    return this.fileIndexer.getStatus();
  }

  async clearIndex(): Promise<void> {
    await this.fileIndexer.clear();
  }

  getStats(): IndexStats {
    return this.fileIndexer.getStats();
  }

  getAvailableDrives(): string[] {
    return this.mftpParser.getDrives();
  }

  async loadFromDatabase(): Promise<void> {
    await this.fileIndexer.loadFromDatabase();
  }
}

export const indexService = new IndexService();
