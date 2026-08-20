const { getRedisClient } = require("./redisClient");
const { fetchRawPosts } = require("./socialMediaMock");

const TTL_SECONDS = Number(process.env.REPORTS_CACHE_TTL_SECONDS || 60);

function cacheKey(disasterId) {
  return `community-reports:${disasterId}`;
}

function normalize(rawPosts) {
  return rawPosts.map((p) => ({
    content: p.body,
    user: p.author_handle,
    created_at: p.posted_at,
  }));
}

/**
 * Cache-aside flow:
 *   Request -> Redis GET -> hit? return : call external -> normalize
 *   -> Redis SETEX -> return
 *
 * On external-service failure we serve a stale cached value if one exists
 * (better than a 502 for a read endpoint), and only propagate the error if
 * there is truly nothing to return.
 */
async function getCommunityReports(disasterId) {
  const redis = await getRedisClient();
  const key = cacheKey(disasterId);

  const cached = await redis.get(key);
  if (cached) {
    return { source: "cache", reports: JSON.parse(cached) };
  }

  try {
    const raw = await fetchRawPosts(disasterId);
    const normalized = normalize(raw);
    await redis.setEx(key, TTL_SECONDS, JSON.stringify(normalized));
    // Keep a longer-lived copy purely as an emergency fallback for outages.
    await redis.setEx(`${key}:stale`, TTL_SECONDS * 30, JSON.stringify(normalized));
    return { source: "external", reports: normalized };
  } catch (err) {
    // Fall back to a stale value (ignoring TTL expiry) if we have one, using
    // a secondary "stale" key we refresh on every successful fetch below.
    const stale = await redis.get(`${key}:stale`);
    if (stale) {
      return { source: "stale-fallback", reports: JSON.parse(stale) };
    }
    const notFoundErr = new Error(
      "Community reports service is unavailable and no cached data exists"
    );
    notFoundErr.status = 503;
    notFoundErr.cause = err;
    throw notFoundErr;
  }
}

module.exports = { getCommunityReports, cacheKey, TTL_SECONDS };
