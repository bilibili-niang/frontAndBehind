import os from 'os';
import fs from 'fs';
import { execSync } from 'child_process';

let cachedDrives: string[] | null = null;
let cachedAt = 0;
const DRIVES_CACHE_TTL_MS = 5 * 60 * 1000;

function normalizeDriveNames(values: string[]): string[] {
  return Array.from(
    new Set(
      values
        .map((value) => value.trim().toUpperCase())
        .filter((value) => /^[A-Z]:$/.test(value))
    )
  );
}

function parseWmicOutput(output: string): string[] {
  return normalizeDriveNames(output.split(/\r?\n/));
}

function parsePowerShellOutput(output: string): string[] {
  return normalizeDriveNames(
    output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => `${line.replace(':', '')}:`)
  );
}

function detectWithPowerShell(): string[] {
  const output = execSync(
    'powershell -NoProfile -Command "Get-PSDrive -PSProvider FileSystem | Select-Object -ExpandProperty Name"',
    { encoding: 'utf8' }
  );
  return parsePowerShellOutput(output);
}

function detectWithWmic(): string[] {
  const output = execSync('wmic logicaldisk get name', { encoding: 'utf8' });
  return parseWmicOutput(output);
}

function detectByFsProbe(): string[] {
  const drives: string[] = [];
  for (let code = 67; code <= 90; code++) {
    const letter = String.fromCharCode(code);
    const rootPath = `${letter}:\\`;
    if (fs.existsSync(rootPath)) {
      drives.push(`${letter}:`);
    }
  }

  if (fs.existsSync('C:\\')) {
    drives.unshift('C:');
  }

  return normalizeDriveNames(drives);
}

export function getAvailableDrives(): string[] {
  const platform = os.platform();

  if (platform !== 'win32') {
    return ['/'];
  }

  if (cachedDrives && Date.now() - cachedAt < DRIVES_CACHE_TTL_MS) {
    return cachedDrives;
  }

  const detectors: Array<() => string[]> = [detectByFsProbe, detectWithPowerShell, detectWithWmic];

  for (const detector of detectors) {
    try {
      const drives = detector();
      if (drives.length > 0) {
        cachedDrives = drives;
        cachedAt = Date.now();
        return drives;
      }
    } catch (error) {
      console.warn('[Drives] detector failed:', error);
    }
  }

  cachedDrives = ['C:'];
  cachedAt = Date.now();
  return ['C:'];
}
