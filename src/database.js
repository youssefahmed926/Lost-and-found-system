const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");
const file = path.resolve(process.env.DB_FILE || "./data/lost-found.sqlite");
fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
const db = new Database(file);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL COLLATE NOCASE, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'student' CHECK(role IN ('student','admin')), created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY, title TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('lost','found')), category TEXT NOT NULL, description TEXT NOT NULL, location TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','under_review','returned')), is_archived INTEGER NOT NULL DEFAULT 0, reporter_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT DEFAULT CURRENT_TIMESTAMP, archived_at TEXT);
    CREATE TABLE IF NOT EXISTS claims(id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE, claimant_id INTEGER NOT NULL REFERENCES users(id), proof TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')), created_at TEXT DEFAULT CURRENT_TIMESTAMP, reviewed_at TEXT, UNIQUE(item_id,claimant_id));
    CREATE INDEX IF NOT EXISTS idx_items_active ON items(is_archived,created_at);
    CREATE INDEX IF NOT EXISTS idx_claims_item_status ON claims(item_id,status);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_one_approved_claim_per_item ON claims(item_id) WHERE status='approved';
  `);
  const email = (process.env.ADMIN_EMAIL || "admin@lostfound.local").toLowerCase();
  if (!db.prepare("SELECT id FROM users WHERE email=?").get(email)) {
    const hash = require("bcryptjs").hashSync(process.env.ADMIN_PASSWORD || "Admin12345!", 12);
    db.prepare("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'admin')").run("System Administrator",email,hash);
  }
}
module.exports = { db, initializeDatabase };
