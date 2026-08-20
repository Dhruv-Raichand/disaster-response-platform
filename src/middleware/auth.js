const jwt = require("jsonwebtoken");

// Mock user directory. In a real system this would be a users table with
// hashed passwords; a take-home assignment does not need that.
const MOCK_USERS = {
  admin: { username: "admin", role: "admin" },
  contributor: { username: "contributor", role: "contributor" },
};

function issueToken(username) {
  const user = MOCK_USERS[username];
  if (!user) return null;
  return jwt.sign(user, process.env.JWT_SECRET || "dev-secret", {
    expiresIn: process.env.JWT_EXPIRES_IN || "12h",
  });
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Missing or malformed Authorization header" });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || "dev-secret");
    req.user = payload;
    return next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

/**
 * Authorization rule (see README):
 *   admin       -> create / update / delete
 *   contributor -> create / update only
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Role '${req.user.role}' is not permitted to perform this action`,
      });
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole, issueToken, MOCK_USERS };
