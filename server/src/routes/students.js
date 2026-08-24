const express = require("express");
const db = require("../db");
const { requireAuth } = require("../middleware/auth");
const { studentRow } = require("../lib/studentStats");

const router = express.Router();
router.use(requireAuth);

function getOwnedStudent(studentId, departmentId) {
  return db
    .prepare(
      `SELECT s.* FROM students s
       JOIN classes c ON c.id = s.class_id
       WHERE s.id = ? AND c.department_id = ?`
    )
    .get(studentId, departmentId);
}

router.patch("/:studentId", (req, res) => {
  const student = getOwnedStudent(req.params.studentId, req.departmentId);
  if (!student) return res.status(404).json({ error: "Student not found" });

  const { name, rollno } = req.body || {};
  const nextName = name !== undefined ? String(name).trim() : student.name;
  const nextRollno = rollno !== undefined ? Number(rollno) : student.rollno;
  if (!nextName) {
    return res.status(400).json({ error: "Name cannot be empty" });
  }
  if (!Number.isInteger(nextRollno) || nextRollno <= 0) {
    return res.status(400).json({ error: "Roll number must be a positive whole number" });
  }

  const clash = db
    .prepare("SELECT id FROM students WHERE class_id = ? AND rollno = ? AND id != ?")
    .get(student.class_id, nextRollno, student.id);
  if (clash) {
    return res.status(409).json({ error: "Another student in this class already has that roll number" });
  }

  db.prepare("UPDATE students SET name = ?, rollno = ? WHERE id = ?").run(nextName, nextRollno, student.id);
  res.json({ student: studentRow(getOwnedStudent(student.id, req.departmentId)) });
});

router.delete("/:studentId", (req, res) => {
  const student = getOwnedStudent(req.params.studentId, req.departmentId);
  if (!student) return res.status(404).json({ error: "Student not found" });
  db.prepare("DELETE FROM students WHERE id = ?").run(student.id);
  res.json({ ok: true });
});

router.post("/:studentId/acknowledge", (req, res) => {
  const student = getOwnedStudent(req.params.studentId, req.departmentId);
  if (!student) return res.status(404).json({ error: "Student not found" });
  db.prepare("UPDATE students SET notice_acknowledged = 1 WHERE id = ?").run(student.id);
  res.json({ student: studentRow(getOwnedStudent(student.id, req.departmentId)) });
});

module.exports = router;
