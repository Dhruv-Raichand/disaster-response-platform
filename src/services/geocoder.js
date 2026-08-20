/**
 * Geocoding service abstraction.
 *
 * Why an interface: the app should not be coupled to one provider, and tests
 * should be deterministic and network-free. `MockGeocoder` is used by
 * default (GEOCODER_PROVIDER=mock). A real provider (Nominatim, Google,
 * Mapbox, etc.) could be dropped in behind the same `resolve()` contract
 * without touching callers.
 */

// Deterministic lookup table. Longest / most specific keys are checked first
// so "Manhattan, NYC" matches before a bare "NYC".
const KNOWN_PLACES = [
  { pattern: /manhattan/i, name: "Manhattan, NYC", latitude: 40.7831, longitude: -73.9712 },
  { pattern: /brooklyn/i, name: "Brooklyn, NYC", latitude: 40.6782, longitude: -73.9442 },
  { pattern: /queens/i, name: "Queens, NYC", latitude: 40.7282, longitude: -73.7949 },
  { pattern: /new york|nyc/i, name: "New York, NY", latitude: 40.7128, longitude: -74.006 },
  { pattern: /london/i, name: "London, UK", latitude: 51.5074, longitude: -0.1278 },
  { pattern: /los angeles|\bla\b/i, name: "Los Angeles, CA", latitude: 34.0522, longitude: -118.2437 },
  { pattern: /chicago/i, name: "Chicago, IL", latitude: 41.8781, longitude: -87.6298 },
  { pattern: /miami/i, name: "Miami, FL", latitude: 25.7617, longitude: -80.1918 },
  { pattern: /tokyo/i, name: "Tokyo, Japan", latitude: 35.6762, longitude: 139.6503 },
  { pattern: /mumbai/i, name: "Mumbai, India", latitude: 19.076, longitude: 72.8777 },
  { pattern: /delhi/i, name: "Delhi, India", latitude: 28.7041, longitude: 77.1025 },
];

class MockGeocoder {
  /**
   * Extracts a place mention from free text and resolves it to coordinates.
   * Falls back to null lat/lng (not an error) if nothing recognizable is
   * found, so disaster creation never hard-fails on geocoding.
   */
  async resolve(description) {
    for (const place of KNOWN_PLACES) {
      if (place.pattern.test(description)) {
        return {
          locationName: place.name,
          latitude: place.latitude,
          longitude: place.longitude,
          resolved: true,
        };
      }
    }
    return { locationName: null, latitude: null, longitude: null, resolved: false };
  }
}

// Placeholder for a real provider. Not implemented for this assignment -
// external API keys were explicitly optional per the brief - but kept here
// to show where it would plug in.
class NominatimGeocoder {
  async resolve(_description) {
    throw new Error("NominatimGeocoder not configured for this environment");
  }
}

function getGeocoder() {
  const provider = process.env.GEOCODER_PROVIDER || "mock";
  if (provider === "nominatim") return new NominatimGeocoder();
  return new MockGeocoder();
}

module.exports = { getGeocoder, MockGeocoder, NominatimGeocoder };
