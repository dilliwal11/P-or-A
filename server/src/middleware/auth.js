const db = require("../db");

const getUserStmt = db.prepare("SELECT id, department_id FROM users WHERE id = ?");

exports.requireAuth = function (req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Not signed in" });
  }
  const user = getUserStmt.get(req.session.userId);
  if (!user) {
    return res.status(401).json({ error: "Not signed in" });
  }
  req.userId = user.id;
  req.departmentId = user.department_id;
  next();
};
