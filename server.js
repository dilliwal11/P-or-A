var http = require("http");
var std = require("./student");
var setting = require("./setting");
var httpMsgs = require("./httpMsgs");
var session = require("./session");
var qs = require("querystring");
var fs = require("fs");
var path = require("path");
var csv = require("fast-csv");

var UPLOAD_DIR = path.join(__dirname, "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Resolves a client-supplied file name to a path inside UPLOAD_DIR only,
// stripping any directory components so a name like "../../etc/passwd"
// can't escape the upload directory (path traversal).
function safeUploadPath(name) {
	return path.join(UPLOAD_DIR, path.basename(String(name || "")));
}

function readBody(req, resp, onEnd) {
	var reqBody = "";
	var tooLarge = false;
	req.on("data", function (data) {
		reqBody += data;
		if (reqBody.length > 1e7 && !tooLarge) {
			tooLarge = true;
			httpMsgs.show413(req, resp);
			req.destroy();
		}
	});
	req.on("end", function () {
		if (tooLarge) return;
		onEnd(qs.parse(reqBody));
	});
}

http.createServer(function (req, resp) {
	var sess = session.get(req, resp);

	switch (req.method) {
	case "GET":
		if (req.url === "/home") {
			httpMsgs.showHome(req, resp);
		}
		else if (req.url === "/signUp") {
			httpMsgs.regPage(req, resp);
		}
		else if (req.url === "/students") {
			httpMsgs.sendForm(req, resp);
		}
		else if (req.url === "/atsheet") {
			std.choose(req, resp, sess.tableName);
		}
		else if (req.url === "/at") {
			httpMsgs.showDone(req, resp);
		}
		else if (req.url === "/already") {
			httpMsgs.csvfile(req, resp);
		}
		else {
			httpMsgs.show404(req, resp);
		}
		break;

	case "POST":
		if (req.url === "/home") {
			readBody(req, resp, function (logData) {
				sess.tableName = logData.userid + logData.psw;
				std.choose(req, resp, sess.tableName);
			});
		}
		else if (req.url === "/signUp") {
			readBody(req, resp, function (formdata) {
				sess.tableName = formdata.UsrName + formdata.pswd;
				std.makeSheet(req, resp, formdata);
			});
		}
		else if (req.url === "/already") {
			readBody(req, resp, function (formdata) {
				var filePath = safeUploadPath(formdata.csvName);
				var rows = [];

				fs.createReadStream(filePath)
					.on("error", function (err) {
						httpMsgs.show500(req, resp, err);
					})
					.pipe(csv.parse())
					.on("data", function (row) {
						rows.push(row);
					})
					.on("end", function () {
						std.upload(req, resp, rows, sess.tableName);
					});
			});
		}
		else if (req.url === "/students") {
			readBody(req, resp, function (formdata) {
				if (formdata.limitno) {
					sess.limitNo = Number(formdata.limitno);
					httpMsgs.details(req, resp, formdata);
				}
				else if (formdata.stdName) {
					if (formdata.file) {
						var rows = [[formdata.subcls, ""]];
						for (var i = 0; i < sess.limitNo; i++) {
							rows.push([formdata.stdName[i], formdata.rollno[i], ""]);
						}
						var ws = fs.createWriteStream(safeUploadPath(formdata.subcls + ".csv"));
						csv.write(rows).pipe(ws);
					}
					std.add(req, resp, formdata, sess.limitNo, sess.tableName);
				}
				else {
					httpMsgs.show404(req, resp);
				}
			});
		}
		else if (req.url === "/atsheet") {
			readBody(req, resp, function (sheetData) {
				std.getSheet(req, resp, sheetData, sess.tableName);
			});
		}
		else if (req.url === "/at") {
			readBody(req, resp, function (sheetData) {
				if (sheetData.rst) {
					std.resetSheet(req, resp, sheetData, sess.tableName);
				}
				else {
					std.update(req, resp, sheetData, sess.tableName, function () {
						httpMsgs.showList(req, resp, sheetData);
					});
				}
			});
		}
		else {
			httpMsgs.show404(req, resp);
		}
		break;

	case "PUT":
		if (req.url === "/atsheet") {
			readBody(req, resp, function (sheetData) {
				std.update(req, resp, sheetData, sess.tableName);
			});
		}
		else {
			httpMsgs.show404(req, resp);
		}
		break;

	default:
		httpMsgs.show405(req, resp);
		break;
	}
}).listen(process.env.PORT || 9000, function () {
	console.log("started listening at :" + (process.env.PORT || 9000));
});
