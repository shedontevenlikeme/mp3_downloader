import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const QUEUE_DIR = path.join(
  os.homedir(),
  '.local',
  'state',
  'yt-wrapper',
);
const QUEUE_FILE = path.join(QUEUE_DIR, 'queue.json');
const TEMP_FILE = path.join(
  QUEUE_DIR,
  'queue.json.tmp',
);

export async function loadQueue() {
  try {
    const raw = await fs.readFile(QUEUE_FILE, 'utf8');
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

export async function saveQueue(queue) {
  await fs.mkdir(QUEUE_DIR, { recursive: true });
  await fs.writeFile(
    TEMP_FILE,
    JSON.stringify(queue, null, 2),
    'utf8',
  );
  await fs.rename(TEMP_FILE, QUEUE_FILE);
}
