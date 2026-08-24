const express = require("express");
const db = require("../db");
const { requireAuth } = require("../middleware/auth");
const departments = require("../lib/departments");

const router = express.Router();
router.use(requireAuth);

function departmentInfo(departmentId) {
  const dept = db.prepare("SELECT * FROM departments WHERE id = ?").get(departmentId);
  return { id: dept.id, name: dept.name, members: departments.membersOf(dept.id) };
}

router.get("/", (req, res) => {
  res.json({ department: departmentInfo(req.departmentId) });
});

router.patch("/", (req, res) => {
  const { name } = req.body || {};
  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ error: "Department name cannot be empty" });
  }
  const clash = db
    .prepare("SELECT id FROM departments WHERE name = ? AND id != ?")
    .get(name.trim(), req.departmentId);
  if (clash) {
    return res.status(409).json({ error: "A department with that name already exists" });
  }
  db.prepare("UPDATE departments SET name = ? WHERE id = ?").run(name.trim(), req.departmentId);
  res.json({ department: departmentInfo(req.departmentId) });
});

// Moves the caller into the named department (creating it if it doesn't
// exist yet), leaving their current one. Classes stay with the department,
// not the user, so this immediately swaps which classes they can see.
router.post("/switch", (req, res) => {
  const { name } = req.body || {};
  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ error: "Department name is required" });
  }
  const dept = departments.findOrCreate(name.trim());
  db.prepare("UPDATE users SET department_id = ? WHERE id = ?").run(dept.id, req.userId);
  res.json({ department: departmentInfo(dept.id) });
});

module.exports = router;
