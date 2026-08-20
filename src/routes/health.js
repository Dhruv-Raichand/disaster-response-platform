const express = require("express");
const pool = require("../db/pool");
const { getRedisClient } = require("../services/redisClient");

const router = express.Router();

router.get("/", async (req, res) => {
  const status = { api: "ok", postgres: "unknown", redis: "unknown" };

  try {
    await pool.query("SELECT 1");
    status.postgres = "ok";
  } catch {
    status.postgres = "error";
  }

  try {
    const redis = await getRedisClient();
    await redis.ping();
    status.redis = "ok";
  } catch {
    status.redis = "error";
  }

  const healthy = status.postgres === "ok" && status.redis === "ok";
  res.status(healthy ? 200 : 503).json(status);
});

module.exports = router;
