const request = require("supertest");
const createApp = require("../src/app");
const pool = require("../src/db/pool");
const { getRedisClient } = require("../src/services/redisClient");
const { adminToken } = require("./helpers");

const app = createApp();

let disasterId;

beforeAll(async () => {
  const res = await request(app)
    .post("/disasters")
    .set("Authorization", `Bearer ${adminToken()}`)
    .send({ title: "Resources Test Disaster", description: "Flooding in Manhattan, NYC." });
  disasterId = res.body.data.id;
});

afterAll(async () => {
  await pool.query("DELETE FROM disasters WHERE id = $1", [disasterId]);
  await pool.end();
  const redis = await getRedisClient();
  await redis.quit();
});

describe("GET /disasters/:id/resources (Haversine geospatial search)", () => {
  it("returns only resources within the radius, sorted by distance", async () => {
    const res = await request(app)
      .get(`/disasters/${disasterId}/resources`)
      .query({ lat: 40.7831, lng: -73.9712, radius: 15 })
      .set("Authorization", `Bearer ${adminToken()}`);

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    // London resource (seeded) must never appear within a 15km NYC radius
    expect(res.body.data.find((r) => r.name.includes("London"))).toBeUndefined();
    // results must be sorted ascending by distance
    const distances = res.body.data.map((r) => r.distance_km);
    const sorted = [...distances].sort((a, b) => a - b);
    expect(distances).toEqual(sorted);
  });

  it("rejects an invalid radius (400)", async () => {
    const res = await request(app)
      .get(`/disasters/${disasterId}/resources`)
      .query({ lat: 40.7831, lng: -73.9712, radius: -5 })
      .set("Authorization", `Bearer ${adminToken()}`);

    expect(res.status).toBe(400);
  });
});
