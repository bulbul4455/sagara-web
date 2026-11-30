#!/usr/bin/env node
/**
 * Initialize the SAGARA SQLite history database.
 *
 * Usage:
 *   node scripts/init-db.mjs
 *   SQLITE_PATH=/opt/sagara/data/furnace.db node scripts/init-db.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'

const dbPath = process.env.SQLITE_PATH || path.join(process.cwd(), 'data', 'furnace.db')
const schemaPath = path.join(process.cwd(), 'data', 'schema.sql')

fs.mkdirSync(path.dirname(dbPath), { recursive: true })

const schema = fs.readFileSync(schemaPath, 'utf8')
const db = new Database(dbPath)
db.exec(schema)
db.close()

console.log(`SQLite history database ready: ${dbPath}`)
