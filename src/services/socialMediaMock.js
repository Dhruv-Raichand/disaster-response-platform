/**
 * Mock external social-media service.
 *
 * Real Twitter/X integration would add OAuth/API-key complexity without
 * exercising the engineering skill this assignment cares about (fetching,
 * normalizing, caching, and handling failure of an external dependency).
 * This module simulates that dependency: variable latency, an occasional
 * failure, and a "raw" shape that must be normalized by the caller.
 */

let callCount = 0;

function getCallCount() {
  return callCount;
}

function resetCallCount() {
  callCount = 0;
}

const SAMPLE_POSTS = [
  { text: "Need drinking water near Manhattan, running low", handle: "citizen123" },
  { text: "Shelter on 5th Ave is at capacity, redirecting people uptown", handle: "reliefworker_nyc" },
  { text: "Roads flooded near the bridge, avoid the area", handle: "local_news_nyc" },
  { text: "Volunteers needed at the community center by noon", handle: "citizen456" },
  { text: "Power is out in several blocks, generators requested", handle: "citizen789" },
];

/**
 * Simulates an external API call. Throws ~10% of the time to exercise
 * failure handling in the caller.
 */
async function fetchRawPosts(disasterId) {
  callCount += 1;

  // simulate network latency
  await new Promise((resolve) => setTimeout(resolve, 50 + Math.random() * 100));

  if (Math.random() < 0.1) {
    const err = new Error("Social media service temporarily unavailable");
    err.code = "EXTERNAL_SERVICE_UNAVAILABLE";
    throw err;
  }

  // "Raw" external shape - intentionally different field names/casing from
  // our normalized internal shape, to make normalization a real step.
  return SAMPLE_POSTS.map((post, idx) => ({
    post_id: `${disasterId}-${idx}`,
    body: post.text,
    author_handle: post.handle,
    posted_at: new Date(Date.now() - idx * 60_000).toISOString(),
  }));
}

module.exports = { fetchRawPosts, getCallCount, resetCallCount };
