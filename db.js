var sqlDb = require("mssql");
var setting = require("./setting");

var poolPromise = null;

function getPool() {
	if (!poolPromise) {
		poolPromise = new sqlDb.ConnectionPool(setting.dbConfig).connect();
		poolPromise.catch(function (err) {
			console.log(err);
			poolPromise = null;
		});
	}
	return poolPromise;
}

// executeSql(sql, callback) or executeSql(sql, params, callback).
// params is an optional array of {name, type, value} bound with mssql's
// parameterized request.input() to avoid building SQL by string concatenation.
exports.executeSql = function (sql, params, callback) {
	if (typeof params === "function") {
		callback = params;
		params = null;
	}

	getPool()
		.then(function (pool) {
			var req = pool.request();
			if (params) {
				params.forEach(function (p) {
					req.input(p.name, p.type, p.value);
				});
			}
			return req.query(sql);
		})
		.then(function (result) {
			callback(result.recordset);
		})
		.catch(function (err) {
			console.log(err);
			callback(null, err);
		});
};

exports.sql = sqlDb;
