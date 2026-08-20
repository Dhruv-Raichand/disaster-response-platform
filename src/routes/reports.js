const express = require("express");
const pool = require("../db/pool");
const { requireAuth } = require("../middleware/auth");
const { getCommunityReports } = require("../services/reportsService");

const router = express.Router({ mergeParams: true });

// GET /disasters/:id/reports
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const { id: disasterId } = req.params;

    const disasterCheck = await pool.query("SELECT id FROM disasters WHERE id = $1", [
      disasterId,
    ]);
    if (!disasterCheck.rows.length) {
      return res.status(404).json({ error: "Disaster not found" });
    }

    const { source, reports } = await getCommunityReports(disasterId);
    res.json({ data: reports, count: reports.length, cache: source });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
