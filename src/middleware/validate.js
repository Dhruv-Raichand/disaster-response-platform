const VALID_STATUSES = ["active", "monitoring", "resolved", "archived"];

function validateDisasterCreate(req, res, next) {
  const { title, description, tags, status } = req.body || {};
  const errors = [];

  if (!title || typeof title !== "string" || !title.trim()) {
    errors.push("title is required and must be a non-empty string");
  }
  if (!description || typeof description !== "string" || !description.trim()) {
    errors.push("description is required and must be a non-empty string");
  }
  if (tags !== undefined && !Array.isArray(tags)) {
    errors.push("tags must be an array of strings");
  }
  if (tags && Array.isArray(tags) && !tags.every((t) => typeof t === "string")) {
    errors.push("tags must be an array of strings");
  }
  if (status !== undefined && !VALID_STATUSES.includes(status)) {
    errors.push(`status must be one of: ${VALID_STATUSES.join(", ")}`);
  }

  if (errors.length) {
    return res.status(400).json({ error: "Validation failed", details: errors });
  }
  return next();
}

function validateDisasterUpdate(req, res, next) {
  const { title, description, tags, status } = req.body || {};
  const errors = [];

  if (title !== undefined && (typeof title !== "string" || !title.trim())) {
    errors.push("title must be a non-empty string");
  }
  if (description !== undefined && (typeof description !== "string" || !description.trim())) {
    errors.push("description must be a non-empty string");
  }
  if (tags !== undefined && (!Array.isArray(tags) || !tags.every((t) => typeof t === "string"))) {
    errors.push("tags must be an array of strings");
  }
  if (status !== undefined && !VALID_STATUSES.includes(status)) {
    errors.push(`status must be one of: ${VALID_STATUSES.join(", ")}`);
  }

  if (errors.length) {
    return res.status(400).json({ error: "Validation failed", details: errors });
  }
  return next();
}

function validateNearbyQuery(req, res, next) {
  const { lat, lng, radius } = req.query;
  const errors = [];

  const latitude = Number(lat);
  const longitude = Number(lng);
  const radiusKm = radius === undefined ? 10 : Number(radius);

  if (lat === undefined || Number.isNaN(latitude) || latitude < -90 || latitude > 90) {
    errors.push("lat is required and must be a number between -90 and 90");
  }
  if (lng === undefined || Number.isNaN(longitude) || longitude < -180 || longitude > 180) {
    errors.push("lng is required and must be a number between -180 and 180");
  }
  if (Number.isNaN(radiusKm) || radiusKm <= 0) {
    errors.push("radius must be a positive number (km)");
  }
  if (radiusKm > 20000) {
    errors.push("radius must not exceed 20000 km");
  }

  if (errors.length) {
    return res.status(400).json({ error: "Validation failed", details: errors });
  }

  req.geoQuery = { latitude, longitude, radiusKm };
  return next();
}

module.exports = {
  validateDisasterCreate,
  validateDisasterUpdate,
  validateNearbyQuery,
  VALID_STATUSES,
};
