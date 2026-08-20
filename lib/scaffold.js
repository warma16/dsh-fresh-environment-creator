import { promises as fs } from 'node:fs';
import path from 'node:path';

export async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

export async function pathExists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

/**
 * Write a file, creating parent dirs. Won't overwrite an existing file unless
 * `force` is set. Returns what happened.
 */
export async function writeFileForce(p, content, force) {
  await ensureDir(path.dirname(p));
  const exists = await pathExists(p);
  if (exists && !force) return { written: false, exists: true };
  await fs.writeFile(p, content, 'utf8');
  return { written: true, exists };
}
