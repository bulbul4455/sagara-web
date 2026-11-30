import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'

const DEFAULT_DB_PATH = path.join(process.cwd(), 'data', 'furnace.db')
const SCHEMA_PATH = path.join(process.cwd(), 'data', 'schema.sql')

declare global {
  // eslint-disable-next-line no-var
  var __sagaraDb: Database.Database | undefined
}

function openDb(): Database.Database {
  const dbPath = process.env.SQLITE_PATH || DEFAULT_DB_PATH
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })

  const db = new Database(dbPath)
  const schema = fs.readFileSync(SCHEMA_PATH, 'utf8')
  db.exec(schema)
  return db
}

/**
 * Singleton SQLite connection for server-side API routes.
 * The MQTT logger uses the same database file from a separate process.
 */
export function getDb(): Database.Database {
  if (!globalThis.__sagaraDb) {
    globalThis.__sagaraDb = openDb()
  }
  return globalThis.__sagaraDb
}
