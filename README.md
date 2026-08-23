# P-or-A (Present or Absent)

A minimal student attendance tracker built directly on Node's `http` module
(no framework) and backed by SQLite (via Node's built-in `node:sqlite`) —
no external database server to install or run.

Each registered user ("faculty") gets their own dynamically-created table
(named from their username+password) holding `studentName`, `rollno`,
`subjectClass`, `present`, `absent` and `notify` columns. A faculty member
can add students to a class by hand or via CSV import/export, then take
attendance per class session; students absent for several consecutive
sessions are flagged.

## Setup

```bash
npm install
cp .env.example .env   # optional - defaults work out of the box
npm start               # listens on PORT (default 9000)
```

That's it — no database server to install or configure. The SQLite file
is created automatically at `./data/app.db` (or wherever `DB_FILE` in
`.env` points) the first time the server starts.

Requires Node 22.5+ (for the built-in `node:sqlite` module). You'll see a
one-line `ExperimentalWarning: SQLite is an experimental feature` on
startup — that's expected and harmless, not an error.

## Routes

| Method | Path       | Purpose                                          |
|--------|------------|---------------------------------------------------|
| GET/POST | `/home`    | Login (selects the caller's table)             |
| GET/POST | `/signUp`  | Register a new user (creates their table)       |
| GET/POST | `/students`| Add students by hand, optionally export a CSV  |
| GET/POST | `/already` | Import students from a previously exported CSV |
| GET/POST | `/atsheet` | Choose a class/subject to take attendance for  |
| POST     | `/at`      | Submit attendance, or reset a student's absence streak |

Session state (which table the logged-in caller is working against, and
the last "number of students" count entered) is tracked server-side via an
httpOnly `sid` cookie, issued automatically on first request.

## What changed

This codebase had several bugs that made it non-functional or unsafe to
run as-is; these passes fixed the ones listed below without changing the
overall design (raw `http` server, per-user dynamic tables, CSV
import/export).

### Switched from MSSQL to SQLite

The original app required a locally running Microsoft SQL Server instance
just to start, which was the single biggest barrier to trying it out.
`db.js` now uses Node's built-in `node:sqlite` module instead of the
`mssql` package — no server to install, no credentials to configure, just
a file. `setting.js`'s `DB_SERVER`/`DB_USER`/`DB_PASSWORD`/etc. collapsed
into a single `DB_FILE` path. Query parameters changed from mssql's typed
`request.input(name, sql.VarChar, value)` calls to plain `@name`-keyed
objects, since SQLite doesn't need a separate type declaration per value.
The same identifier allow-list (below) still guards table names, since
that protection is unrelated to which database engine is underneath.

### Earlier fixes

- **Wouldn't start at all**: `require("queryString")` referenced a
  package that doesn't exist (Node's built-in module is lowercase
  `querystring`); there was also no `package.json`, so `npm install` had
  nothing to install. Both fixed; `fast-csv` and `stringbuilder` are now
  declared dependencies (the `mssql` dependency was later removed
  entirely — see above).
- **`db.js` used a removed mssql API** (`sqlDb.Connection`), which no
  longer exists in any maintained version of the `mssql` package. This
  was fixed by rewriting against the current `ConnectionPool`/`Request`
  API at the time, and later made moot entirely by the SQLite switch.
- **SQL injection**: every query was built by concatenating request data
  (including table names) directly into SQL strings. Values are now bound
  as parameterized query values; table names (which can't be
  parameterized) are validated against a strict `[A-Za-z][A-Za-z0-9_]*`
  allow-list before use, both at signup/login time and on every
  subsequent query, closing off nested-quote/statement injection there
  too.
- **Hardcoded DB credentials committed to the repo**, in two separate
  files (`setting.js` and a wholly unused duplicate, `dbconfig.js`, which
  nothing actually imported). Removed the duplicate; `setting.js` now
  reads from environment variables (see `.env.example`).
- **Global session state**: `server.js` stored the logged-in user's table
  name and "student count" in bare module-level variables (`info`,
  `store`). Under concurrent requests one user's login could leak into
  another user's session (e.g. attendance recorded against the wrong
  table). Replaced with a real per-request session (`session.js`), keyed
  by an httpOnly cookie.
- **Path traversal**: the CSV import/export handlers took a file name
  directly from the request body and passed it straight to
  `fs.createReadStream`/`createWriteStream`, so a client could read or
  overwrite arbitrary files on the server. File names are now resolved
  through `path.basename` into a fixed `uploads/` directory.
- **CSV import was structurally broken**: it called the per-row `upload()`
  insert function once per CSV *row event*, but that function's own logic
  assumed it had been handed the *entire file's rows* in one flat array.
  It also called `showDone`/`show500` once per row, which throws once a
  response has already ended. Import now buffers all rows from the parse
  stream and inserts them in one pass, responding exactly once.
- **CSV export wrote to the same destination stream from multiple
  independent `fast-csv` writer streams** (one `.pipe(ws)` call per
  student row), which risks the first writer closing the file after only
  the header line. Export now builds the full row set in memory and pipes
  it through a single writer.
- **Double/missing HTTP responses**: several handlers (`resetSheet`,
  `update` via the `PUT /atsheet` route, oversized-body handling) either
  never called `resp.end()` — leaving the client hanging — or could call
  `show500`/`showDone` more than once per request, which crashes the
  process (`ERR_HTTP_HEADERS_SENT`). All batched DB operations now track
  completion and respond exactly once.
- **Dead/unreachable code removed**: a duplicated `case "DELETE"` block in
  the request switch (JavaScript only ever runs the first matching case,
  so the second was unreachable); the `DELETE /employees` route, which
  referenced an `emp` variable that was never defined anywhere and an
  `emp` DB table that's never created — it would throw a `ReferenceError`
  before ever reaching `student.js`; and three unused `student.js`
  functions (`createSheet`, `getForm`, `getList`) left over from an
  earlier design, two of which referenced things that no longer exist
  (`httpMsgs.sendHtml`, a static `sheet` table).
- A missing space in one hand-built SQL string (`"...notify = 3where
  rollno = ..."`) that made the reset-streak query invalid SQL is now
  moot since that query is parameterized.

## Known limitations (not addressed in this pass)

These are real design weaknesses worth knowing about, but fixing them
would mean changing the data model/auth flow rather than fixing a bug, so
they were left alone rather than guessed at:

- **Passwords are stored in plain text** — literally as part of a SQL
  table name — with no hashing. A proper fix means a real `users` table
  (hashed password, surrogate user id) and an `attendance` table keyed by
  that user id, rather than one dynamically-named table per user.
- **Sessions are in-memory and single-process**, so they don't survive a
  restart and won't work if the app is ever scaled to multiple processes.
  Fine for a single small deployment; would need a shared store (Redis,
  DB-backed sessions, signed cookies) otherwise.
- **SQLite is single-writer**: fine for one faculty member at a time (this
  app's actual usage pattern), but concurrent writers from multiple
  processes/machines would contend on the file. If this ever needs a real
  multi-instance deployment, swap `db.js` for Postgres (or restore the
  mssql version from git history) — `student.js`'s parameterized-query
  interface would barely need to change.
- **`node:sqlite` is still an experimental Node API** (stable/non-flagged
  status isn't guaranteed yet); it works well here but is worth knowing if
  you're pinning Node versions for production.
- **The CSV `<input type="file">` field is submitted as a plain text path**,
  not an actual file upload (the form has no `enctype="multipart/form-data"`
  and the server only ever parses urlencoded bodies). This means "import
  from CSV" only works if the file already exists in the server's
  `uploads/` directory under the name typed into the field — real
  multipart upload support was out of scope here.
- All generated HTML is built with hand-written string concatenation and
  interpolates data (e.g. student names) without escaping, so a student
  name containing HTML would render as markup. Low risk given the app's
  single-operator use case, but worth knowing if it's ever exposed more
  broadly.
