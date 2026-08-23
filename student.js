var db = require("./db");
var httpMsgs = require("./httpMsgs");
var sql = db.sql;

// The per-user table name is derived from a username+password pair and used
// directly as a SQL identifier, which can't be parameterized like a normal
// value. Restrict it to a safe character set to prevent SQL injection via
// the table name.
var IDENTIFIER_RE = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

function isValidIdentifier(name) {
	return typeof name === "string" && IDENTIFIER_RE.test(name);
}

// rows is the full parsed CSV: rows[0] = [subjectClass, ""], the rest are
// [studentName, rollno, ""] rows.
exports.upload = function (req, resp, rows, tName) {
	try {
		if (!rows || !rows.length) throw new Error("Input not valid");
		if (!isValidIdentifier(tName)) throw new Error("Invalid session - please log in again");

		var subjectClass = rows[0][0];
		var studentRows = rows.slice(1);

		if (studentRows.length === 0) {
			httpMsgs.showDone(req, resp);
			return;
		}

		var pending = studentRows.length;
		var responded = false;
		var sqlText = "INSERT into " + tName + " (studentName,rollno,subjectClass) VALUES (@studentName,@rollno,@subjectClass)";

		studentRows.forEach(function (row) {
			db.executeSql(sqlText, [
				{ name: "studentName", type: sql.VarChar, value: row[0] },
				{ name: "rollno", type: sql.Int, value: parseInt(row[1], 10) },
				{ name: "subjectClass", type: sql.VarChar, value: subjectClass }
			], function (data, err) {
				if (err) {
					if (!responded) {
						responded = true;
						httpMsgs.show500(req, resp, err);
					}
					return;
				}
				pending--;
				if (pending === 0 && !responded) {
					responded = true;
					httpMsgs.showDone(req, resp);
				}
			});
		});
	}
	catch (ex) {
		httpMsgs.show500(req, resp, ex);
	}
};

exports.makeSheet = function (req, resp, data) {
	var tName = data.UsrName + data.pswd;
	if (!isValidIdentifier(tName)) {
		httpMsgs.show500(req, resp, new Error("Username and password may only contain letters, numbers and underscores"));
		return;
	}
	db.executeSql(
		"create table " + tName + " (studentName varchar(25), subjectClass varchar(25), rollno int, present int, absent int, notify int)",
		function (data, err) {
			if (err) {
				httpMsgs.show500(req, resp, err);
			} else {
				httpMsgs.sendForm(req, resp, data);
			}
		}
	);
};

exports.choose = function (req, resp, tName) {
	if (!isValidIdentifier(tName)) {
		httpMsgs.show500(req, resp, new Error("Invalid session - please log in again"));
		return;
	}
	var sqlText = "select distinct subjectClass from " + tName;
	db.executeSql(sqlText, function (data, err) {
		if (err) {
			httpMsgs.show500(req, resp, err);
		} else {
			httpMsgs.attsheet(req, resp, data);
		}
	});
};

exports.add = function (req, resp, reqBody, count, tName) {
	try {
		if (!reqBody) throw new Error("Input not valid");
		if (!isValidIdentifier(tName)) throw new Error("Invalid session - please log in again");

		var total = Number(count) || 0;
		if (total === 0) {
			httpMsgs.showDone(req, resp);
			return;
		}

		var pending = total;
		var responded = false;
		var sqlText = "INSERT into " + tName + "(studentName,rollno,subjectClass) VALUES (@studentName,@rollno,@subjectClass)";

		for (var i = 0; i < total; i++) {
			db.executeSql(sqlText, [
				{ name: "studentName", type: sql.VarChar, value: reqBody.stdName[i] },
				{ name: "rollno", type: sql.Int, value: parseInt(reqBody.rollno[i], 10) },
				{ name: "subjectClass", type: sql.VarChar, value: reqBody.subcls }
			], function (data, err) {
				if (err) {
					if (!responded) {
						responded = true;
						httpMsgs.show500(req, resp, err);
					}
					return;
				}
				pending--;
				if (pending === 0 && !responded) {
					responded = true;
					httpMsgs.showDone(req, resp);
				}
			});
		}
	}
	catch (ex) {
		httpMsgs.show500(req, resp, ex);
	}
};

// onDone is called once every row has been updated successfully; defaults to
// a bare 200 response. On error, show500 is sent (once) instead.
exports.update = function (req, resp, reqBody, tName, onDone) {
	try {
		if (!reqBody) throw new Error("Input not valid");
		if (!isValidIdentifier(tName)) throw new Error("Invalid session - please log in again");

		var count = Number(reqBody.stdNo) || 0;
		if (count === 0) {
			(onDone || function () { httpMsgs.show200(req, resp); })();
			return;
		}

		var pending = count;
		var responded = false;

		for (var i = 0; i < count; i++) {
			var attendance = Number(reqBody.aten[i]);
			var sqlText;
			var params;

			if (attendance > 0) {
				sqlText = "UPDATE " + tName + " SET present = @present WHERE rollno = @rollno";
				params = [
					{ name: "present", type: sql.Int, value: attendance },
					{ name: "rollno", type: sql.Int, value: Number(reqBody.roll[i]) }
				];
			} else {
				var counter = Number(reqBody.counter[i]) + 1;
				sqlText = "UPDATE " + tName + " SET absent = @absent, notify = @notify WHERE rollno = @rollno";
				params = [
					{ name: "absent", type: sql.Int, value: attendance },
					{ name: "notify", type: sql.Int, value: counter },
					{ name: "rollno", type: sql.Int, value: Number(reqBody.roll[i]) }
				];
			}

			db.executeSql(sqlText, params, function (data, err) {
				if (err) {
					if (!responded) {
						responded = true;
						httpMsgs.show500(req, resp, err);
					}
					return;
				}
				pending--;
				if (pending === 0 && !responded) {
					responded = true;
					(onDone || function () { httpMsgs.show200(req, resp); })();
				}
			});
		}
	}
	catch (ex) {
		httpMsgs.show500(req, resp, ex);
	}
};

exports.resetSheet = function (req, resp, rData, tName) {
	try {
		if (!rData) throw new Error("Input not valid");
		if (!isValidIdentifier(tName)) throw new Error("Invalid session - please log in again");

		var rst = Array.isArray(rData.rst) ? rData.rst : [rData.rst];
		var rollrst = Array.isArray(rData.rollrst) ? rData.rollrst : [rData.rollrst];

		if (rst.length === 0) {
			httpMsgs.show200(req, resp);
			return;
		}

		var pending = rst.length;
		var responded = false;
		var sqlText = "update " + tName + " set notify = @notify where rollno = @rollno";

		for (var i = 0; i < rst.length; i++) {
			db.executeSql(sqlText, [
				{ name: "notify", type: sql.Int, value: parseInt(rst[i], 10) },
				{ name: "rollno", type: sql.Int, value: parseInt(rollrst[i], 10) }
			], function (data, err) {
				if (err) {
					if (!responded) {
						responded = true;
						httpMsgs.show500(req, resp, err);
					}
					return;
				}
				pending--;
				if (pending === 0 && !responded) {
					responded = true;
					httpMsgs.show200(req, resp);
				}
			});
		}
	}
	catch (ex) {
		httpMsgs.show500(req, resp, ex);
	}
};

exports.getSheet = function (req, resp, data, tName) {
	if (!isValidIdentifier(tName)) {
		httpMsgs.show500(req, resp, new Error("Invalid session - please log in again"));
		return;
	}
	var sqlText = "select studentName,subjectClass,rollno,present,absent,notify from " + tName + " where subjectClass = @subjectClass";
	db.executeSql(sqlText, [
		{ name: "subjectClass", type: sql.VarChar, value: data.branch }
	], function (data, err) {
		if (err) {
			httpMsgs.show500(req, resp, err);
		} else {
			httpMsgs.showSheet(req, resp, data);
		}
	});
};
