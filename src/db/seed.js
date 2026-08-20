require("dotenv").config();
const pool = require("./pool");

// Sample resources scattered around Manhattan / NYC for easy local demoing
// against the mock geocoder's "Manhattan, NYC" -> 40.7831, -73.9712 result.
const resources = [
  { name: "Upper West Side Shelter", type: "shelter", latitude: 40.7870, longitude: -73.9754 },
  { name: "Mount Sinai Hospital", type: "hospital", latitude: 40.7900, longitude: -73.9530 },
  { name: "Harlem Food Bank", type: "food", latitude: 40.8116, longitude: -73.9465 },
  { name: "Central Park Water Station", type: "water", latitude: 40.7812, longitude: -73.9665 },
  { name: "Midtown Rescue Squad", type: "rescue", latitude: 40.7549, longitude: -73.9840 },
  { name: "Brooklyn Heights Shelter", type: "shelter", latitude: 40.6959, longitude: -73.9956 },
  { name: "JFK Airport Relief Hub", type: "food", latitude: 40.6413, longitude: -73.7781 },
  { name: "London Bridge Shelter", type: "shelter", latitude: 51.5079, longitude: -0.0877 },
];

async function seed() {
  try {
    await pool.query("DELETE FROM resources");
    for (const r of resources) {
      await pool.query(
        `INSERT INTO resources (name, type, latitude, longitude) VALUES ($1, $2, $3, $4)`,
        [r.name, r.type, r.latitude, r.longitude]
      );
    }
    console.log(`Seeded ${resources.length} resources.`);
  } catch (err) {
    console.error("Seed failed:", err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

seed();
