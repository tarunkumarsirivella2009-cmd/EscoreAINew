import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSchema } from '../src/types/escore.ts';
import { createInitialSeedData } from './seed.ts';
import { applyDemoUpgradeMigration } from './seedDemoUpgrade.ts';
import { repairQuestionBank } from './questionRepair.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'escore-db.json');

let memoryDb: DatabaseSchema | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadDb(): DatabaseSchema {
  if (memoryDb) {
    return memoryDb;
  }

  ensureDataDir();

  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      if (parsed && Array.isArray(parsed.students) && Array.isArray(parsed.questions)) {
        const seed = createInitialSeedData();
        const existingQuestionIds = new Set(parsed.questions.map((q) => q.id));
        for (const q of seed.questions) {
          if (!existingQuestionIds.has(q.id)) {
            parsed.questions.push(q);
          }
        }
        const existingTopicIds = new Set(parsed.topics.map((t) => t.id));
        for (const t of seed.topics) {
          if (!existingTopicIds.has(t.id)) {
            parsed.topics.push(t);
          }
        }
        parsed.completedLessons = parsed.completedLessons || {};
        parsed.completedStudyItems = parsed.completedStudyItems || {};
        applyDemoUpgradeMigration(parsed);
        repairQuestionBank(parsed);
        memoryDb = parsed;
        saveDb(memoryDb);
        return memoryDb;
      }
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }

  memoryDb = createInitialSeedData();
  applyDemoUpgradeMigration(memoryDb);
  saveDb(memoryDb);
  return memoryDb;
}

export function saveDb(db: DatabaseSchema): void {
  ensureDataDir();
  memoryDb = db;
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function resetDbToSeed(): DatabaseSchema {
  const seed = createInitialSeedData();
  applyDemoUpgradeMigration(seed);
  saveDb(seed);
  return seed;
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}
