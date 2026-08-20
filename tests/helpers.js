const { issueToken } = require("../src/middleware/auth");

function adminToken() {
  return issueToken("admin");
}

function contributorToken() {
  return issueToken("contributor");
}

module.exports = { adminToken, contributorToken };
