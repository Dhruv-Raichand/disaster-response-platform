const express = require("express");
const pool = require("../db/pool");
const { getGeocoder } = require("../services/geocoder");
const { requireAuth, requireRole } = require("../middleware/auth");
const {
  validateDisasterCreate,
  validateDisasterUpdate,
} = require("../middleware/validate");

const router = express.Router();

function serialize(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    location: {
      name: row.location_name,
      latitude: row.latitude,
      longitude: row.longitude,
    },
    tags: row.tags,
    status: row.status,
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// GET /disasters?tag=flood&status=active
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const { tag, status } = req.query;
    const clauses = [];
    const params = [];

    if (tag) {
      params.push(tag);
      clauses.push(`$${params.length} = ANY(tags)`);
    }
    if (status) {
      params.push(status);
      clauses.push(`status = $${params.length}`);
    }

    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const { rows } = await pool.query(
      `SELECT * FROM disasters ${where} ORDER BY created_at DESC`,
      params
    );
    res.json({ data: rows.map(serialize), count: rows.length });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query("SELECT * FROM disasters WHERE id = $1", [
      req.params.id,
    ]);
    if (!rows.length) return res.status(404).json({ error: "Disaster not found" });
    res.json({ data: serialize(rows[0]) });
  } catch (err) {
    next(err);
  }
});

// admin + contributor can create
router.post(
  "/",
  requireAuth,
  requireRole("admin", "contributor"),
  validateDisasterCreate,
  async (req, res, next) => {
    try {
      const { title, description, tags = [], status = "active" } = req.body;

      // Location resolution: extract place mention from description and
      // resolve to lat/lng via the geocoder abstraction (mock by default).
      const geocoder = getGeocoder();
      const location = await geocoder.resolve(description);

      const { rows } = await pool.query(
        `INSERT INTO disasters
           (title, description, location_name, latitude, longitude, tags, status, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          title,
          description,
          location.locationName,
          location.latitude,
          location.longitude,
          tags,
          status,
          req.user.username,
        ]
      );

      const disaster = serialize(rows[0]);

      const io = req.app.get("io");
      if (io) io.emit("disaster_created", disaster);

      res.status(201).json({ data: disaster });
    } catch (err) {
      next(err);
    }
  }
);

// admin + contributor can update
router.patch(
  "/:id",
  requireAuth,
  requireRole("admin", "contributor"),
  validateDisasterUpdate,
  async (req, res, next) => {
    try {
      const { rows: existingRows } = await pool.query(
        "SELECT * FROM disasters WHERE id = $1",
        [req.params.id]
      );
      if (!existingRows.length) {
        return res.status(404).json({ error: "Disaster not found" });
      }

      const current = existingRows[0];
      const { title, description, tags, status } = req.body;

      // Re-resolve location only if description changed.
      let locationName = current.location_name;
      let latitude = current.latitude;
      let longitude = current.longitude;
      if (description && description !== current.description) {
        const geocoder = getGeocoder();
        const location = await geocoder.resolve(description);
        locationName = location.locationName;
        latitude = location.latitude;
        longitude = location.longitude;
      }

      const { rows } = await pool.query(
        `UPDATE disasters SET
           title = $1,
           description = $2,
           location_name = $3,
           latitude = $4,
           longitude = $5,
           tags = $6,
           status = $7,
           updated_at = now()
         WHERE id = $8
         RETURNING *`,
        [
          title ?? current.title,
          description ?? current.description,
          locationName,
          latitude,
          longitude,
          tags ?? current.tags,
          status ?? current.status,
          req.params.id,
        ]
      );

      const disaster = serialize(rows[0]);
      const io = req.app.get("io");
      if (io) io.emit("disaster_updated", disaster);

      res.json({ data: disaster });
    } catch (err) {
      next(err);
    }
  }
);

// admin ONLY can delete - the authorization rule required by the assignment
router.delete("/:id", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      "DELETE FROM disasters WHERE id = $1 RETURNING id",
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Disaster not found" });

    const io = req.app.get("io");
    if (io) io.emit("disaster_deleted", { id: req.params.id });

    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
