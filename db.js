var DatabaseSync = require("node:sqlite").DatabaseSync;
var fs = require("fs");
var path = require("path");
var setting = require("./setting");

fs.mkdirSync(path.dirname(setting.dbFile), { recursive: true });

var db = new DatabaseSync(setting.dbFile);

// executeSql(sql, callback) or executeSql(sql, params, callback).
// params is an optional object of named values bound to @name placeholders
// in the SQL text (SQLite values are bound as-is, with no separate "type"
// to declare like the mssql driver this replaced needed).
exports.executeSql = function (sql, params, callback) {
	if (typeof params === "function") {
		callback = params;
		params = null;
	}

	try {
		var stmt = db.prepare(sql);
		var isSelect = /^\s*select/i.test(sql);
		var result = isSelect
			? (params ? stmt.all(params) : stmt.all())
			: (params ? stmt.run(params) : stmt.run());
		callback(isSelect ? result : []);
	}
	catch (err) {
		console.log(err);
		callback(null, err);
	}
};
