var path = require("path");

// SQLite database file location. Override via DB_FILE if you want it
// somewhere other than ./data/app.db (e.g. a shared path in production).
exports.dbFile = process.env.DB_FILE
	? path.resolve(process.env.DB_FILE)
	: path.join(__dirname, "data", "app.db");

exports.httpMsgsFormat = "HTML";
