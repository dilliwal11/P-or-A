const db = require("../db");

const countsStmt = db.prepare(`
  SELECT
    SUM(CASE WHEN present = 1 THEN 1 ELSE 0 END) AS presentCount,
    SUM(CASE WHEN present = 0 THEN 1 ELSE 0 END) AS absentCount
  FROM attendance_records WHERE student_id = ?
`);
const recordsDescStmt = db.prepare(
  "SELECT present FROM attendance_records WHERE student_id = ? ORDER BY date DESC"
);

// Consecutive absences is derived from real history (most recent date
// backward) rather than a hand-maintained counter, so it can never drift
// from what was actually recorded and a corrected past record naturally
// recomputes it.
function currentStreak(studentId) {
  let streak = 0;
  for (const r of recordsDescStmt.iterate(studentId)) {
    if (r.present === 0) streak++;
    else break;
  }
  return streak;
}

function statsFor(studentId) {
  const counts = countsStmt.get(studentId);
  return {
    presentCount: counts.presentCount || 0,
    absentCount: counts.absentCount || 0,
    consecutiveAbsences: currentStreak(studentId)
  };
}

function studentRow(row) {
  const stats = statsFor(row.id);
  return {
    id: row.id,
    name: row.name,
    rollno: row.rollno,
    classId: row.class_id,
    noticeAcknowledged: !!row.notice_acknowledged,
    ...stats
  };
}

module.exports = { statsFor, studentRow };
