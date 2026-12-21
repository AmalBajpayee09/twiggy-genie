CREATE TABLE IF NOT EXISTS restaurants(
 id text PRIMARY KEY, name text NOT NULL, city text NOT NULL, cuisine text NOT NULL,
 lat float8 NOT NULL CHECK(abs(lat)<=90), lng float8 NOT NULL CHECK(abs(lng)<=180),
 rating real NOT NULL, is_open boolean NOT NULL, open_hours text NOT NULL, price_band smallint NOT NULL,
 description text NOT NULL
);
CREATE INDEX IF NOT EXISTS discovery ON restaurants(city,is_open,cuisine);
CREATE TABLE IF NOT EXISTS dishes(
 id text PRIMARY KEY, restaurant_id text NOT NULL REFERENCES restaurants(id), name text NOT NULL,
 veg_type text NOT NULL CHECK(veg_type IN ('veg','nonveg','egg')), jain_friendly boolean NOT NULL,
 spice_level int NOT NULL CHECK(spice_level BETWEEN 0 AND 5), allergens text[] NOT NULL,
 price int NOT NULL CHECK(price>0), prep_minutes int NOT NULL CHECK(prep_minutes>0), rating real NOT NULL
);
CREATE INDEX IF NOT EXISTS menus ON dishes(restaurant_id,price);
CREATE TABLE IF NOT EXISTS accounts(
 id uuid PRIMARY KEY, email text UNIQUE, password_hash text, profile jsonb NOT NULL,
 version int NOT NULL DEFAULT 1, created_at timestamptz DEFAULT now(),
 CHECK((email IS NULL)=(password_hash IS NULL)),
 CHECK(profile ? 'diet' AND profile->>'diet' IN ('veg','nonveg','eggetarian','jain')),
 CHECK(profile ? 'budget' AND (profile->>'budget')::integer>0)
);
CREATE TABLE IF NOT EXISTS sessions(
 digest text PRIMARY KEY, owner uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS expiry ON sessions(expires);
CREATE OR REPLACE VIEW active_profiles AS
 SELECT digest,id,email,profile,version FROM sessions JOIN accounts ON accounts.id=sessions.owner
 WHERE expires>now();
