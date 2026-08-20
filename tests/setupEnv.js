process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";
process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgres://drp_user:drp_password@localhost:5432/disaster_response";
process.env.REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";
process.env.REPORTS_CACHE_TTL_SECONDS = "60";
