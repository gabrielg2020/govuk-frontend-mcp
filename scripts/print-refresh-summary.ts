import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { DATA_FILE_NAMES, summariseRefresh } from './refresh-summary.js';
import type { DataFile, DataSnapshot } from './refresh-summary.js';

const MAX_FILE_BYTES = 64 * 1024 * 1024;

function readCommitted(path: string): string {
  return execFileSync('git', ['show', `HEAD:${path}`], { encoding: 'utf8', maxBuffer: MAX_FILE_BYTES });
}

function readWorking(path: string): string {
  return readFileSync(join(process.cwd(), path), 'utf8');
}

function loadSnapshot(read: (path: string) => string): DataSnapshot {
  const entries = DATA_FILE_NAMES.map((name): [string, DataFile] => [name, JSON.parse(read(`src/data/${name}`))]);
  return Object.fromEntries(entries) as DataSnapshot;
}

const latestFrontend = process.argv[2];
if (!latestFrontend) throw new Error('Pass the latest govuk-frontend version as the first argument.');

process.stdout.write(summariseRefresh(loadSnapshot(readCommitted), loadSnapshot(readWorking), latestFrontend));
