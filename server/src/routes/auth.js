const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("../db");
const departments = require("../lib/departments");

const router = express.Router();

const USERNAME_RE = /^[A-Za-z][A-Za-z0-9_]{2,31}$/;

function publicUser(row) {
  return { id: row.id, name: row.name, username: row.username };
}

function departmentInfo(departmentId) {
  const dept = db.prepare("SELECT * FROM departments WHERE id = ?").get(departmentId);
  return { id: dept.id, name: dept.name, members: departments.membersOf(dept.id) };
}

router.post("/register", async (req, res) => {
  const { name, username, password, department } = req.body || {};

  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ error: "Name is required" });
  }
  if (typeof username !== "string" || !USERNAME_RE.test(username)) {
    return res.status(400).json({
      error: "Username must be 3-32 characters, start with a letter, and contain only letters, numbers, and underscores"
    });
  }
  if (typeof password !== "string" || password.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters" });
  }
  if (typeof department !== "string" || !department.trim()) {
    return res.status(400).json({ error: "Department is required" });
  }

  const existing = db.prepare("SELECT id FROM users WHERE username = ?").get(username);
  if (existing) {
    return res.status(409).json({ error: "Username is already taken" });
  }

  const dept = departments.findOrCreate(department.trim());
  const passwordHash = await bcrypt.hash(password, 10);
  const info = db
    .prepare("INSERT INTO users (name, username, password_hash, department_id) VALUES (?, ?, ?, ?)")
    .run(name.trim(), username, passwordHash, dept.id);

  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(info.lastInsertRowid);
  req.session.userId = user.id;
  res.status(201).json({ user: publicUser(user), department: departmentInfo(dept.id) });
});

router.post("/login", async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== "string" || typeof password !== "string") {
    return res.status(400).json({ error: "Username and password are required" });
  }

  const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
  const ok = user && (await bcrypt.compare(password, user.password_hash));
  if (!ok) {
    return res.status(401).json({ error: "Invalid username or password" });
  }

  req.session.userId = user.id;
  res.json({ user: publicUser(user), department: departmentInfo(user.department_id) });
});

router.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.json({ ok: true });
  });
});

router.get("/me", (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Not signed in" });
  }
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.session.userId);
  if (!user) {
    return res.status(401).json({ error: "Not signed in" });
  }
  res.json({ user: publicUser(user), department: departmentInfo(user.department_id) });
});

module.exports = router;
