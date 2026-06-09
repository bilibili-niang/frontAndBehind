import { UsnChange } from '../types';
import fs from 'fs';
import path from 'path';

export class UsnMonitor {
  private monitoredDrives: Set<string> = new Set();
  private changes: UsnChange[] = [];
  private lastCheckTime: Map<string, number> = new Map();
  private directorySnapshots: Map<string, Set<string>> = new Map();
  private checkInterval: number = 1000;
  private isRunning: boolean = false;
  private intervalId: NodeJS.Timer | null = null;

  startMonitoring(driveLetter: string): void {
    const drive = driveLetter.toUpperCase();
    this.monitoredDrives.add(drive);
    this.lastCheckTime.set(drive, Date.now());

    const rootPath = `${drive}:/`;
    this.directorySnapshots.set(drive, new Set());

    if (!this.isRunning) {
      this.startChecker();
    }
  }

  stopMonitoring(driveLetter?: string): void {
    if (driveLetter) {
      const drive = driveLetter.toUpperCase();
      this.monitoredDrives.delete(drive);
      this.lastCheckTime.delete(drive);
      this.directorySnapshots.delete(drive);
    } else {
      this.monitoredDrives.clear();
      this.lastCheckTime.clear();
      this.directorySnapshots.clear();
    }

    if (this.monitoredDrives.size === 0 && this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      this.isRunning = false;
    }
  }

  private startChecker(): void {
    this.isRunning = true;
    this.intervalId = setInterval(() => {
      this.checkChanges();
    }, this.checkInterval);
  }

  private async checkChanges(): Promise<void> {
    for (const drive of this.monitoredDrives) {
      await this.checkDriveChanges(drive);
    }
  }

  private async checkDriveChanges(drive: string): Promise<void> {
    const rootPath = `${drive}:/`;
    const previousSnapshot = this.directorySnapshots.get(drive) || new Set();
    const currentSnapshot = new Set<string>();

    try {
      await this.buildSnapshot(rootPath, currentSnapshot);
    } catch {
      return;
    }

    const previousSet = previousSnapshot;
    const currentSet = currentSnapshot;

    for (const filePath of currentSet) {
      if (!previousSet.has(filePath)) {
        this.changes.push({
          filePath,
          changeType: 'create',
          timestamp: Date.now()
        });
      }
    }

    for (const filePath of previousSet) {
      if (!currentSet.has(filePath)) {
        this.changes.push({
          filePath,
          changeType: 'delete',
          timestamp: Date.now()
        });
      }
    }

    this.directorySnapshots.set(drive, currentSnapshot);
    this.lastCheckTime.set(drive, Date.now());
  }

  private async buildSnapshot(dirPath: string, snapshot: Set<string>): Promise<void> {
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      snapshot.add(fullPath);

      if (entry.isDirectory()) {
        await this.buildSnapshot(fullPath, snapshot);
      }
    }
  }

  getChanges(): UsnChange[] {
    const result = [...this.changes];
    this.changes = [];
    return result;
  }

  resetCheckpoint(): void {
    this.changes = [];
  }

  setCheckInterval(interval: number): void {
    this.checkInterval = interval;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.startChecker();
    }
  }
}
