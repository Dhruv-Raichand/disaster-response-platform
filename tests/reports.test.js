const request = require("supertest");
const createApp = require("../src/app");
const pool = require("../src/db/pool");
const { getRedisClient } = require("../src/services/redisClient");
const socialMediaMock = require("../src/services/socialMediaMock");
const { adminToken } = require("./helpers");

const app = createApp();

let disasterId;

beforeAll(async () => {
  const res = await request(app)
    .post("/disasters")
    .set("Authorization", `Bearer ${adminToken()}`)
    .send({ title: "Report Test Disaster", description: "Flooding near Miami." });
  disasterId = res.body.data.id;
});

afterAll(async () => {
  await pool.query("DELETE FROM disasters WHERE id = $1", [disasterId]);
  const redis = await getRedisClient();
  await redis.del(`community-reports:${disasterId}`);
  await redis.del(`community-reports:${disasterId}:stale`);
  await pool.end();
  await redis.quit();
});

describe("GET /disasters/:id/reports (external integration + caching)", () => {
  it("calls the external mock once, then serves cached data on the next request", async () => {
    socialMediaMock.resetCallCount();

    const first = await request(app)
      .get(`/disasters/${disasterId}/reports`)
      .set("Authorization", `Bearer ${adminToken()}`);

    expect(first.status).toBe(200);
    expect(first.body.cache).toBe("external");
    expect(first.body.data.length).toBeGreaterThan(0);
    expect(first.body.data[0]).toHaveProperty("content");
    expect(first.body.data[0]).toHaveProperty("user");
    expect(first.body.data[0]).toHaveProperty("created_at");

    const second = await request(app)
      .get(`/disasters/${disasterId}/reports`)
      .set("Authorization", `Bearer ${adminToken()}`);

    expect(second.status).toBe(200);
    expect(second.body.cache).toBe("cache");

    // Only the first request should have hit the "external" mock.
    expect(socialMediaMock.getCallCount()).toBe(1);
  });
});
