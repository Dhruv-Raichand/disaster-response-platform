const express = require("express");
const pool = require("../db/pool");
const { requireAuth } = require("../middleware/auth");
const { validateNearbyQuery } = require("../middleware/validate");

const router = express.Router({ mergeParams: true });

/**
 * GET /disasters/:id/resources?lat=&lng=&radius=
 *
 * Geospatial approach: plain PostgreSQL (no PostGIS) using the Haversine
 * formula, computed inside SQL so the database - not the app - does the
 * filtering and sorting. See README "Geospatial search" for the trade-off
 * vs PostGIS ST_DWithin + GiST index.
 */
router.get("/", requireAuth, validateNearbyQuery, async (req, res, next) => {
  try {
    const { id: disasterId } = req.params;
    const { latitude, longitude, radiusKm } = req.geoQuery;

    const disasterCheck = await pool.query("SELECT id FROM disasters WHERE id = $1", [
      disasterId,
    ]);
    if (!disasterCheck.rows.length) {
      return res.status(404).json({ error: "Disaster not found" });
    }

    const { rows } = await pool.query(
      `
      SELECT id, name, type, latitude, longitude, distance_km
      FROM (
        SELECT
          id, name, type, latitude, longitude,
          (
            6371 * acos(
              LEAST(1.0, GREATEST(-1.0,
                cos(radians($1)) * cos(radians(latitude)) *
                cos(radians(longitude) - radians($2)) +
                sin(radians($1)) * sin(radians(latitude))
              ))
            )
          ) AS distance_km
        FROM resources
      ) AS with_distance
      WHERE distance_km <= $3
      ORDER BY distance_km ASC
      `,
      [latitude, longitude, radiusKm]
    );

    res.json({
      data: rows.map((r) => ({
        id: r.id,
        name: r.name,
        type: r.type,
        location: { latitude: r.latitude, longitude: r.longitude },
        distance_km: Number(r.distance_km.toFixed(3)),
      })),
      query: { lat: latitude, lng: longitude, radius_km: radiusKm },
      count: rows.length,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
