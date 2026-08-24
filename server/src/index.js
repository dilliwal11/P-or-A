const path = require("node:path");
const fs = require("node:fs");
require("dotenv").config({ path: path.join(__dirname, "..", "..", ".env") });
const express = require("express");
const session = require("express-session");

require("./db");

const authRoutes = require("./routes/auth");
const departmentRoutes = require("./routes/department");
const classRoutes = require("./routes/classes");
const studentRoutes = require("./routes/students");

const app = express();
const PORT = process.env.PORT || 9000;
const isProd = process.env.NODE_ENV === "production";

app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || "dev-only-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 7
    }
  })
);

app.use("/api/auth", authRoutes);
app.use("/api/department", departmentRoutes);
app.use("/api/classes", classRoutes);
app.use("/api/students", studentRoutes);

app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ error: "Not found" });
  }
  next();
});

const clientDist = path.join(__dirname, "..", "..", "client", "dist", "client", "browser");
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get("*", (req, res) => {
    res.sendFile(path.join(clientDist, "index.html"));
  });
} else if (isProd) {
  console.warn("No client build found at " + clientDist + " - run `npm run build` first.");
}

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => {
  console.log("Server listening on http://localhost:" + PORT);
});
