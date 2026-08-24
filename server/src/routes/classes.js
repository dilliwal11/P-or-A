const express = require("express");
const multer = require("multer");
const { Readable } = require("node:stream");
const csv = require("fast-csv");
const db = require("../db");
const { requireAuth } = require("../middleware/auth");
const { studentRow } = require("../lib/studentStats");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_STUDENTS_PER_BATCH = 200;

router.use(requireAuth);

// Classes belong to the caller's department, not the caller individually,
// so any class a colleague in the same department created is just as
// "owned" here as one the current user created themselves.
function getOwnedClass(classId, departmentId) {
  return db.prepare("SELECT * FROM classes WHERE id = ? AND department_id = ?").get(classId, departmentId);
}

function classRow(row) {
  const studentCount = db
    .prepare("SELECT COUNT(*) AS n FROM students WHERE class_id = ?")
    .get(row.id).n;
  const creator = row.created_by_user_id
    ? db.prepare("SELECT name FROM users WHERE id = ?").get(row.created_by_user_id)
    : null;
  return {
    id: row.id,
    name: row.name,
    archived: !!row.archived_at,
    studentCount,
    createdBy: creator ? creator.name : null
  };
}

function normalizeRoster(input) {
  if (!Array.isArray(input)) return { roster: [], truncated: false };
  const truncated = input.length > MAX_STUDENTS_PER_BATCH;
  const roster = input
    .slice(0, MAX_STUDENTS_PER_BATCH)
    .map((s) => ({
      name: typeof s.name === "string" ? s.name.trim() : "",
      rollno: Number(s.rollno)
    }))
    .filter((s) => s.name && Number.isInteger(s.rollno) && s.rollno > 0);
  return { roster, truncated };
}

function insertRoster(classId, roster) {
  const insert = db.prepare("INSERT OR IGNORE INTO students (class_id, name, rollno) VALUES (?, ?, ?)");
  const insertMany = db.transaction((rows) => {
    let inserted = 0;
    for (const row of rows) {
      const result = insert.run(classId, row.name, row.rollno);
      if (result.changes > 0) inserted++;
    }
    return inserted;
  });
  return insertMany(roster);
}

// ---- Classes ----

router.get("/", (req, res) => {
  const includeArchived = req.query.includeArchived === "true";
  const rows = db
    .prepare(
      includeArchived
        ? "SELECT * FROM classes WHERE department_id = ? ORDER BY archived_at IS NOT NULL, name"
        : "SELECT * FROM classes WHERE department_id = ? AND archived_at IS NULL ORDER BY name"
    )
    .all(req.departmentId);
  res.json({ classes: rows.map(classRow) });
});

router.post("/", (req, res) => {
  const { name } = req.body || {};
  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ error: "Class name is required" });
  }
  const existing = db
    .prepare("SELECT id FROM classes WHERE department_id = ? AND name = ?")
    .get(req.departmentId, name.trim());
  if (existing) {
    return res.status(409).json({ error: "A class with that name already exists" });
  }
  const info = db
    .prepare("INSERT INTO classes (department_id, name, created_by_user_id) VALUES (?, ?, ?)")
    .run(req.departmentId, name.trim(), req.userId);
  res.status(201).json({ class: classRow(getOwnedClass(info.lastInsertRowid, req.departmentId)) });
});

router.patch("/:classId", (req, res) => {
  const cls = getOwnedClass(req.params.classId, req.departmentId);
  if (!cls) return res.status(404).json({ error: "Class not found" });

  const { name, archived } = req.body || {};
  if (name !== undefined) {
    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "Class name cannot be empty" });
    }
    db.prepare("UPDATE classes SET name = ? WHERE id = ?").run(name.trim(), cls.id);
  }
  if (archived !== undefined) {
    db.prepare("UPDATE classes SET archived_at = ? WHERE id = ?").run(
      archived ? new Date().toISOString() : null,
      cls.id
    );
  }
  res.json({ class: classRow(getOwnedClass(cls.id, req.departmentId)) });
});

router.get("/:classId", (req, res) => {
  const cls = getOwnedClass(req.params.classId, req.departmentId);
  if (!cls) return res.status(404).json({ error: "Class not found" });
  res.json({ class: classRow(cls) });
});

router.delete("/:classId", (req, res) => {
  const cls = getOwnedClass(req.params.classId, req.departmentId);
  if (!cls) return res.status(404).json({ error: "Class not found" });
  db.prepare("DELETE FROM classes WHERE id = ?").run(cls.id);
  res.json({ ok: true });
});

// ---- Roster ----

router.get("/:classId/students", (req, res) => {
  const cls = getOwnedClass(req.params.classId, req.departmentId);
  if (!cls) return res.status(404).json({ error: "Class not found" });
  const rows = db.prepare("SELECT * FROM students WHERE class_id = ? ORDER BY rollno").all(cls.id);
  res.json({ students: rows.map(studentRow) });
});

router.post("/:classId/students", (req, res) => {
  const cls = getOwnedClass(req.params.classId, req.departmentId);
  if (!cls) return res.status(404).json({ error: "Class not found" });

  const { roster, truncated } = normalizeRoster((req.body || {}).students);
  if (roster.length === 0) {
    return res.status(400).json({ error: "At least one valid student (name + roll number) is required" });
  }

  const inserted = insertRoster(cls.id, roster);
  const rows = db.prepare("SELECT * FROM students WHERE class_id = ? ORDER BY rollno").all(cls.id);
  res.status(201).json({
    inserted,
    skipped: roster.length - inserted,
    truncated,
    students: rows.map(studentRow)
  });
});

router.post("/:classId/students/import", upload.single("file"), (req, res) => {
  const cls = getOwnedClass(req.params.classId, req.departmentId);
  if (!cls) return res.status(404).json({ error: "Class not found" });
  if (!req.file) return res.status(400).json({ error: "CSV file is required" });

  const roster = [];
  Readable.from(req.file.buffer)
    .pipe(csv.parse({ headers: false }))
    .on("error", (err) => res.status(400).json({ error: "Could not parse CSV: " + err.message }))
    .on("data", (row) => {
      const name = (row[0] || "").trim();
      const rollno = Number(row[1]);
      if (name && Number.isInteger(rollno) && rollno > 0) roster.push({ name, rollno });
    })
    .on("end", () => {
      if (roster.length === 0) {
        return res.status(400).json({ error: "No valid rows found in CSV (expected: name,rollno per line)" });
      }
      const { roster: capped, truncated } = normalizeRoster(roster);
      const inserted = insertRoster(cls.id, capped);
      const rows = db.prepare("SELECT * FROM students WHERE class_id = ? ORDER BY rollno").all(cls.id);
      res.status(201).json({
        inserted,
        skipped: capped.length - inserted,
        truncated,
        students: rows.map(studentRow)
      });
    });
});

router.get("/:classId/students/export", (req, res) => {
  const cls = getOwnedClass(req.params.classId, req.departmentId);
  if (!cls) return res.status(404).json({ error: "Class not found" });
  const rows = db
    .prepare("SELECT name, rollno FROM students WHERE class_id = ? ORDER BY rollno")
    .all(cls.id);

  res.setHeader("Content-Type", "text/csv");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${cls.name.replace(/[^A-Za-z0-9_-]/g, "_")}.csv"`
  );
  // Spreadsheet apps evaluate a leading =/+/-/@ as a formula when a CSV is
  // reopened; a name imported from an untrusted CSV could carry one, so
  // neutralize it here rather than trust it never will.
  csv.writeToStream(
    res,
    rows.map((r) => ({ name: /^[=+\-@]/.test(r.name) ? "'" + r.name : r.name, rollno: r.rollno })),
    { headers: ["name", "rollno"] }
  );
});

// ---- Attendance ----

router.get("/:classId/attendance", (req, res) => {
  const cls = getOwnedClass(req.params.classId, req.departmentId);
  if (!cls) return res.status(404).json({ error: "Class not found" });
  const date = req.query.date;
  if (typeof date !== "string" || !DATE_RE.test(date)) {
    return res.status(400).json({ error: "date query param (YYYY-MM-DD) is required" });
  }

  const rows = db
    .prepare(
      `SELECT ar.student_id AS studentId, ar.present
       FROM attendance_records ar
       JOIN students s ON s.id = ar.student_id
       WHERE s.class_id = ? AND ar.date = ?`
    )
    .all(cls.id, date);
  res.json({ taken: rows.length > 0, records: rows.map((r) => ({ studentId: r.studentId, present: !!r.present })) });
});

router.post("/:classId/attendance", (req, res) => {
  const cls = getOwnedClass(req.params.classId, req.departmentId);
  if (!cls) return res.status(404).json({ error: "Class not found" });

  const { date, records } = req.body || {};
  if (typeof date !== "string" || !DATE_RE.test(date)) {
    return res.status(400).json({ error: "date (YYYY-MM-DD) is required" });
  }
  if (!Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ error: "records array is required" });
  }

  const upsert = db.prepare(
    `INSERT INTO attendance_records (student_id, date, present) VALUES (?, ?, ?)
     ON CONFLICT(student_id, date) DO UPDATE SET present = excluded.present`
  );
  const clearAck = db.prepare("UPDATE students SET notice_acknowledged = 0 WHERE id = ?");
  const belongsToClass = db.prepare("SELECT id FROM students WHERE id = ? AND class_id = ?");

  const apply = db.transaction((rows) => {
    const touched = [];
    for (const r of rows) {
      const id = Number(r.id);
      if (!belongsToClass.get(id, cls.id)) continue;
      const present = r.present ? 1 : 0;
      upsert.run(id, date, present);
      // A present day breaks any absence streak, so any prior notice
      // acknowledgment (which only applied to that streak) is now stale.
      if (present === 1) clearAck.run(id);
      touched.push(id);
    }
    return touched;
  });

  const touchedIds = apply(records);
  const rows = db.prepare("SELECT * FROM students WHERE class_id = ? ORDER BY rollno").all(cls.id);
  res.json({ students: rows.map(studentRow).filter((s) => touchedIds.includes(s.id)) });
});

router.get("/:classId/attendance/history", (req, res) => {
  const cls = getOwnedClass(req.params.classId, req.departmentId);
  if (!cls) return res.status(404).json({ error: "Class not found" });

  const students = db
    .prepare("SELECT id, name, rollno FROM students WHERE class_id = ? ORDER BY rollno")
    .all(cls.id);
  const records = db
    .prepare(
      `SELECT ar.student_id AS studentId, ar.date, ar.present
       FROM attendance_records ar
       JOIN students s ON s.id = ar.student_id
       WHERE s.class_id = ?
       ORDER BY ar.date DESC`
    )
    .all(cls.id);

  const dates = [...new Set(records.map((r) => r.date))];
  res.json({
    students,
    dates,
    records: records.map((r) => ({ studentId: r.studentId, date: r.date, present: !!r.present }))
  });
});

module.exports = router;
