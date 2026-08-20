const request = require("supertest");
const createApp = require("../src/app");
const pool = require("../src/db/pool");
const { getRedisClient } = require("../src/services/redisClient");
const { adminToken, contributorToken } = require("./helpers");

const app = createApp();

let createdIds = [];

afterEach(async () => {
  if (createdIds.length) {
    await pool.query("DELETE FROM disasters WHERE id = ANY($1)", [createdIds]);
    createdIds = [];
  }
});

afterAll(async () => {
  await pool.end();
  const redis = await getRedisClient();
  await redis.quit();
});

describe("POST /disasters", () => {
  it("creates a disaster and resolves its location (201)", async () => {
    const res = await request(app)
      .post("/disasters")
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({
        title: "Manhattan Flooding",
        description: "Heavy flooding has affected Manhattan, NYC.",
        tags: ["flood"],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.id).toBeDefined();
    expect(res.body.data.location.name).toBe("Manhattan, NYC");
    expect(res.body.data.location.latitude).toBeCloseTo(40.7831, 2);
    expect(res.body.data.location.longitude).toBeCloseTo(-73.9712, 2);

    createdIds.push(res.body.data.id);
  });
});

describe("POST /disasters validation", () => {
  it("rejects an empty title (400)", async () => {
    const res = await request(app)
      .post("/disasters")
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({ title: "", description: "Some description" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Validation failed");
  });
});

describe("DELETE /disasters/:id authorization", () => {
  it("forbids a contributor from deleting a disaster (403)", async () => {
    const create = await request(app)
      .post("/disasters")
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({ title: "Test Disaster", description: "Something happened in London." });

    createdIds.push(create.body.data.id);

    const res = await request(app)
      .delete(`/disasters/${create.body.data.id}`)
      .set("Authorization", `Bearer ${contributorToken()}`);

    expect(res.status).toBe(403);
  });

  it("allows an admin to delete a disaster (204)", async () => {
    const create = await request(app)
      .post("/disasters")
      .set("Authorization", `Bearer ${adminToken()}`)
      .send({ title: "Test Disaster 2", description: "Something happened in Chicago." });

    const res = await request(app)
      .delete(`/disasters/${create.body.data.id}`)
      .set("Authorization", `Bearer ${adminToken()}`);

    expect(res.status).toBe(204);
    // not added to createdIds since it's already deleted
  });
});
