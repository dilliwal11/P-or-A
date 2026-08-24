const db = require("../db");

const findByName = db.prepare("SELECT * FROM departments WHERE name = ?");
const insert = db.prepare("INSERT INTO departments (name) VALUES (?)");

// Department membership is by exact name, no invite/approval step: typing an
// existing department's name joins it, typing a new name creates it. Simple
// by design, but it means the name itself is the only thing gating entry.
function findOrCreate(name) {
  const existing = findByName.get(name);
  if (existing) return existing;
  const info = insert.run(name);
  return db.prepare("SELECT * FROM departments WHERE id = ?").get(info.lastInsertRowid);
}

function membersOf(departmentId) {
  return db
    .prepare("SELECT id, name, username FROM users WHERE department_id = ? ORDER BY name")
    .all(departmentId);
}

module.exports = { findOrCreate, membersOf };
