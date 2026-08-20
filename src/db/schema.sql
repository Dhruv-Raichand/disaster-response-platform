-- Disaster Response Coordination Platform - schema
-- NOTE: Plain PostgreSQL (no PostGIS extension) to keep local setup fast.
-- Geospatial radius search is done with the Haversine formula in SQL instead
-- of PostGIS ST_DWithin. See README "Geospatial search" section for the
-- trade-off discussion.

CREATE TABLE IF NOT EXISTS disasters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  location_name VARCHAR(255),
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  tags TEXT[] NOT NULL DEFAULT '{}',
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'monitoring', 'resolved', 'archived')),
  created_by VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_disasters_tags ON disasters USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_disasters_status ON disasters (status);
CREATE INDEX IF NOT EXISTS idx_disasters_lat_lng ON disasters (latitude, longitude);

CREATE TABLE IF NOT EXISTS resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  type VARCHAR(20) NOT NULL
    CHECK (type IN ('shelter', 'hospital', 'food', 'water', 'rescue')),
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A simple bounding-box pre-filter index. A true spatial index would use
-- PostGIS GiST; this composite index still lets Postgres narrow rows before
-- the Haversine calculation runs. See README for details.
CREATE INDEX IF NOT EXISTS idx_resources_lat_lng ON resources (latitude, longitude);
