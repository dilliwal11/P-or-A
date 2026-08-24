const path = require("node:path");
const fs = require("node:fs");
const Database = require("better-sqlite3");

const DATA_DIR = path.join(__dirname, "..", "data");
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(path.join(DATA_DIR, "app.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// Pre-department schema (users had no department_id, classes were keyed by
// user_id instead of department_id). There's no sound way to auto-invent
// departments for existing accounts, so rather than carry incompatible rows
// forward, drop and recreate on first boot against the new schema.
const legacyUsers = db
  .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'")
  .get();
if (legacyUsers) {
  const cols = db.prepare("PRAGMA table_info(users)").all().map((c) => c.name);
  if (!cols.includes("department_id")) {
    db.exec(`
      DROP TABLE IF EXISTS attendance_records;
      DROP TABLE IF EXISTS students;
      DROP TABLE IF EXISTS classes;
      DROP TABLE IF EXISTS users;
      DROP TABLE IF EXISTS departments;
    `);
  }
}

db.exec(`
  CREATE TABLE IF NOT EXISTS departments (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL COLLATE NOCASE UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    username      TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    department_id INTEGER NOT NULL REFERENCES departments(id),
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS classes (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    department_id     INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    name              TEXT NOT NULL,
    archived_at       TEXT,
    created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at        TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(department_id, name)
  );

  CREATE TABLE IF NOT EXISTS students (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id            INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,
    rollno              INTEGER NOT NULL,
    notice_acknowledged INTEGER NOT NULL DEFAULT 0,
    UNIQUE(class_id, rollno)
  );

  CREATE TABLE IF NOT EXISTS attendance_records (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    date       TEXT NOT NULL,
    present    INTEGER NOT NULL CHECK (present IN (0, 1)),
    UNIQUE(student_id, date)
  );

  CREATE INDEX IF NOT EXISTS idx_users_department ON users(department_id);
  CREATE INDEX IF NOT EXISTS idx_classes_department ON classes(department_id);
  CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id);
  CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON attendance_records(student_id, date);
`);

module.exports = db;
