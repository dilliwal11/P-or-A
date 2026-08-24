# P-or-A (Present or Absent)

A student attendance tracker: an Angular frontend talking to an Express
REST API backed by SQLite. Faculty accounts belong to a **department**
(a shared workspace, joined by name at registration or later) — every
class created by anyone in a department is visible and editable by
every other member. Within a class, faculty manage the roster (add by
hand or CSV import, edit, remove), rename/archive/delete the class
itself, and take attendance per calendar day; students absent 3+ days
in a row are flagged, with a one-click "notice given" acknowledgment.
Full per-date attendance history is kept per class.

This is a full rebuild of an earlier version that was a single raw
`http` server backed by SQL Server. That version was rewritten because
it required a locally running SQL Server instance (`localhost\SQLEXPRESS`)
that doesn't exist on non-Windows machines, so it couldn't run at all
outside of Windows with SQL Server Express installed. See "What changed"
below for the full list of differences.

## Screenshots

| | |
|---|---|
| **Login** | **Register** (join or create a department) |
| ![Login](docs/screenshots/01-login.png) | ![Register](docs/screenshots/02-register.png) |
| **Classes dashboard** | **Manage a class roster** |
| ![Classes dashboard](docs/screenshots/03-dashboard.png) | ![Manage roster](docs/screenshots/04-manage-roster.png) |
| **Take attendance** | **Absence streak flagged** |
| ![Take attendance](docs/screenshots/05-take-attendance.png) | ![Attendance flagged](docs/screenshots/06-attendance-flagged.png) |
| **Attendance history** | **Department (shared members)** |
| ![Attendance history](docs/screenshots/07-history.png) | ![Department](docs/screenshots/08-department.png) |

The design uses a warm indigo/violet palette, pill-shaped buttons with a
lift-on-hover, custom animated radio/checkbox controls, staggered
table-row entrances, and a couple of small celebratory touches — a
pop-in checkmark on save, and a gentle pulse on absence-streak badges
so they actually draw the eye. All CSS-only (no animation library), in
[client/src/styles.css](client/src/styles.css).

## Setup

```bash
npm install                # installs the root, server, and client workspaces
cp .env.example .env       # optional: override PORT / SESSION_SECRET
npm start                  # builds the Angular app, then starts the server
```

Open **http://localhost:9000**. No external database server is required —
data is stored in a SQLite file at `server/data/app.db`, created
automatically on first run.

### Development (live reload)

```bash
npm run dev
```

Runs the Express API (auto-restarting on change) on port 9000 and the
Angular dev server (with live reload) on port 4200, with `/api` requests
proxied from 4200 to 9000. Open **http://localhost:4200** while developing.

## Project layout

```
server/   Express REST API (SQLite via better-sqlite3, session auth)
client/   Angular app (standalone components, signals-based)
```

## API

All routes are under `/api` and return JSON. Auth uses an httpOnly
session cookie.

| Method | Path                                   | Purpose                                        |
|--------|-----------------------------------------|-------------------------------------------------|
| POST   | `/api/auth/register`                   | Create an account, starts a session            |
| POST   | `/api/auth/login`                      | Log in                                         |
| POST   | `/api/auth/logout`                     | Log out                                        |
| GET    | `/api/auth/me`                         | Current user + department (401 if not signed in) |
| GET    | `/api/department`                      | Current department + member list               |
| PATCH  | `/api/department`                      | Rename the current department                  |
| POST   | `/api/department/switch`               | Join (or create) a different department by name |
| GET    | `/api/classes`                         | List the department's classes (`?includeArchived=true`) |
| POST   | `/api/classes`                         | Create a class                                 |
| GET    | `/api/classes/:id`                     | Get one class                                  |
| PATCH  | `/api/classes/:id`                     | Rename and/or archive/unarchive a class        |
| DELETE | `/api/classes/:id`                     | Delete a class (cascades to students + history)|
| GET    | `/api/classes/:id/students`            | List a class's roster with computed stats      |
| POST   | `/api/classes/:id/students`            | Add students to a class                        |
| POST   | `/api/classes/:id/students/import`     | Bulk-import students from an uploaded CSV      |
| GET    | `/api/classes/:id/students/export`     | Download a class's roster as CSV               |
| PATCH  | `/api/students/:id`                    | Edit a student's name/roll number              |
| DELETE | `/api/students/:id`                    | Remove a student (cascades to their history)   |
| POST   | `/api/students/:id/acknowledge`        | Acknowledge the current absence-streak notice  |
| GET    | `/api/classes/:id/attendance?date=`    | Check/prefill a date's recorded attendance     |
| POST   | `/api/classes/:id/attendance`          | Record (or correct) present/absent for a date  |
| GET    | `/api/classes/:id/attendance/history`  | Full per-date attendance grid for a class      |

## What changed from the original version

The previous version (raw `http` server, MSSQL, hand-built HTML
strings) had already been through one bug-fix pass, but the fixes were
built on a design that didn't run anywhere outside a Windows box with
SQL Server Express installed. Rather than patch further, this pass
rebuilt it on a stack that runs the same way on any machine:

- **Database**: MSSQL → SQLite (`better-sqlite3`), file-based, no
  server process to install or configure. The old per-user
  *dynamically-created table* design (a table literally named
  `username+password`) is replaced with normal, properly keyed tables
  (see the later passes below for how those evolved).
- **Passwords**: previously stored in plain text as part of a SQL
  table name. Now hashed with bcrypt.
- **Backend**: raw `http` + manual routing/body-parsing → Express with
  JSON request/response bodies, `express-session` for auth, and
  `multer` for real multipart file uploads.
- **CSV import**: previously took a file *name* from the request body
  and read it off disk from a shared `uploads/` folder (a path-traversal
  risk, and not a real upload). Now a real `multipart/form-data` upload,
  parsed in memory — nothing is written to disk.
- **Frontend**: hand-built HTML string concatenation (via
  `stringbuilder`, unescaped, so a student name containing HTML would
  render as markup) → an Angular app with real templates, which escape
  interpolated values by default.
- **Sessions**: originally in-memory, tied to a bare module object.
  Still in-memory (single-process) via `express-session`'s default
  store — sessions won't survive a server restart or scale to multiple
  processes, same tradeoff as before, just implemented correctly this
  time (no cross-request leakage).

## Second pass: real attendance history + roster management

The first rebuild fixed the "nothing runs" problem but carried over a
few design gaps from the original app. This pass addressed them:

- **Attendance is now per-date, not a running counter.** Previously
  `present`/`absent` were mutable counters incremented on every
  submission, so taking attendance twice for the same day silently
  double-counted, and there was no way to answer "was this student
  here on the 12th?" Attendance is now stored as one record per
  (student, date); present/absent totals and the consecutive-absence
  streak are computed from that history instead of hand-maintained,
  so they can't drift from what was actually recorded. Resubmitting
  for a date you've already taken is treated as a correction (the
  attendance page prefills existing marks and tells you it's already
  recorded) rather than a silent double-count. A history grid
  (`/classes/:id/history`) answers the "was X here on date Y" question
  directly.
- **Students can be edited and removed**; classes can be renamed,
  archived, or deleted (cascading to their students and history).
  Previously the roster was append-only and classes couldn't be
  removed.
- **"Mark all present"** on the attendance page, since most students
  attend most days — previously every student needed an individual
  click every session.
- **The 200-student batch cap is now visible.** Previously exceeding
  it silently dropped the extra rows; the UI now shows a message and
  the server reports it in the response.
- Rows with a name but no roll number (or vice versa) are now flagged
  as errors instead of being silently dropped from the batch, and the
  UI shows how many rows the server actually inserted vs. skipped
  (e.g. a roll number that collided with an existing student).
- **CSV export now neutralizes formula-injection payloads** (a name
  starting with `=`, `+`, `-`, or `@`, which some spreadsheet apps
  would otherwise evaluate as a formula on reopen).

## Third pass: sharing classes across faculty

Classes were originally owned by a single faculty account with no way
to share them. This pass introduced **departments**: every faculty
account belongs to exactly one, and every class belongs to that
department rather than to the individual who created it — so any
class a colleague sets up is immediately visible and fully editable
(roster, attendance, archiving) by every other member. The `/department`
page shows the current department's member list, lets any member
rename it, and lets a faculty member switch into (or create) a
different one, which immediately swaps which classes they can see.
Class listings now show who created each one, useful once a list is
shared among several people.

Department membership is by typing the department's exact name (case
insensitive) — there's no invite/approval step, so treat the name
itself as the thing gating entry, similar to a shared passcode. That's
a deliberate simplicity tradeoff, not an oversight; a real invite flow
(admin-approved membership, per-class instead of per-department
sharing, or view-only collaborators) would be the natural next step if
this needs tighter control.

## Known limitations

- Sessions are in-memory and single-process. Fine for a single small
  deployment; would need a shared store (Redis, etc.) to run more than
  one server process. There's also no interceptor that catches an
  expired session mid-use and redirects to `/login` — a stale tab will
  just show whatever error the failed request produces.
- No password reset flow, no login rate limiting, and the session
  cookie doesn't set `secure: true` for HTTPS deployments — fine for
  local/single-operator use, worth addressing before any public
  deployment.
- Department sharing is all-or-nothing at the department level (every
  member gets full edit access to every class) — there's no per-class
  invite, and no view-only/read-only role.
- No automated tests — this project has been verified through manual
  and scripted (Playwright) smoke testing only, not a checked-in test
  suite.
