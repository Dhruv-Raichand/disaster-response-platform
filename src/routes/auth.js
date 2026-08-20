const express = require("express");
const { issueToken, MOCK_USERS } = require("../middleware/auth");

const router = express.Router();

/**
 * Mock login: no password check, just issues a JWT for a known mock user.
 * POST /auth/login  { "username": "admin" | "contributor" }
 */
router.post("/login", (req, res) => {
  const { username } = req.body || {};
  if (!username || !MOCK_USERS[username]) {
    return res.status(400).json({
      error: `username must be one of: ${Object.keys(MOCK_USERS).join(", ")}`,
    });
  }
  const token = issueToken(username);
  res.json({ token, user: MOCK_USERS[username] });
});

module.exports = router;
