// Database connection settings are read from the environment so that no
// credentials are committed to source control. Copy .env.example to .env
// (or export these variables another way) before starting the server.
exports.dbConfig = {
	server: process.env.DB_SERVER || "localhost\\SQLEXPRESS",
	database: process.env.DB_NAME || "circle",
	user: process.env.DB_USER,
	password: process.env.DB_PASSWORD,
	port: Number(process.env.DB_PORT) || 1433,
	options: {
		trustServerCertificate: process.env.DB_TRUST_CERT !== "false"
	}
};

exports.httpMsgsFormat = "HTML";
