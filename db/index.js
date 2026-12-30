import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { createQueries } from './create-queries.js';
import { readQueries } from './read-queries.js';
import { updateQueries } from './update-queries.js';
import { deleteQueries } from './delete-queries.js';

export function initDatabase(
  dbPath = './piratemp3.db',
  schemaPath = path.join(
    import.meta.dirname,
    'schema.sql',
  ),
) {
  const db = new Database(dbPath);

  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');

  if (fs.existsSync(schemaPath)) {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schema);
  }

  return {
    db,
    ...createQueries(db),
    ...readQueries(db),
    ...updateQueries(db),
    ...deleteQueries(db),
  };
}
