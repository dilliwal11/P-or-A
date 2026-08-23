var crypto = require("crypto");

// In-memory per-process session store: sessionId -> arbitrary session data.
// Replaces the old module-level "info"/"store" globals in server.js, which
// were shared by every concurrent request and let one user's login/table
// name leak into another user's request.
var sessions = new Map();

function parseCookies(header) {
	var out = {};
	if (!header) return out;
	header.split(";").forEach(function (pair) {
		var idx = pair.indexOf("=");
		if (idx === -1) return;
		var key = pair.slice(0, idx).trim();
		var val = pair.slice(idx + 1).trim();
		out[key] = decodeURIComponent(val);
	});
	return out;
}

// Returns the session object for this request, creating one (and queuing a
// Set-Cookie response header) if the request has no valid session yet.
exports.get = function (req, resp) {
	var cookies = parseCookies(req.headers.cookie);
	var sid = cookies.sid;

	if (!sid || !sessions.has(sid)) {
		sid = crypto.randomBytes(18).toString("hex");
		sessions.set(sid, {});
		resp.setHeader("Set-Cookie", "sid=" + sid + "; HttpOnly; Path=/; SameSite=Lax");
	}

	return sessions.get(sid);
};
