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

CREATE TABLE IF NOT EXISTS carts(
 owner uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 version integer NOT NULL DEFAULT 0,
 quantities jsonb NOT NULL DEFAULT '{}',
 restrictions jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS previews(
 digest text PRIMARY KEY,
 owner uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 cart_version int NOT NULL, profile_version int NOT NULL,
 snapshot text NOT NULL, expires timestamptz NOT NULL,
 challenge text, consumed boolean NOT NULL DEFAULT false,
 UNIQUE(owner,digest)
);
CREATE INDEX IF NOT EXISTS preview_expiry ON previews(expires);
CREATE TABLE IF NOT EXISTS orders(
 id uuid PRIMARY KEY, owner uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 preview text NOT NULL UNIQUE, receipt jsonb NOT NULL,
 placed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 step_ms int NOT NULL CHECK(step_ms>0), cancelled boolean NOT NULL DEFAULT false,
 FOREIGN KEY(owner,preview) REFERENCES previews(owner,digest)
);
CREATE INDEX IF NOT EXISTS history ON orders(owner,placed_at DESC);

CREATE TABLE IF NOT EXISTS conversations(
 owner uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 turns jsonb NOT NULL DEFAULT '[]', state jsonb NOT NULL DEFAULT '{}',
 remember boolean NOT NULL DEFAULT true, learn_after timestamptz NOT NULL DEFAULT '-infinity'
);

CREATE TABLE IF NOT EXISTS parties(
 id uuid PRIMARY KEY, host uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 invitation text NOT NULL UNIQUE, expires timestamptz NOT NULL,
 budget int NOT NULL CHECK(budget>0), version int NOT NULL DEFAULT 1,
 members jsonb NOT NULL, placed uuid REFERENCES orders(id)
);
ALTER TABLE previews ADD COLUMN IF NOT EXISTS party uuid REFERENCES parties(id);
CREATE TABLE IF NOT EXISTS catalogue_seed(
 singleton boolean PRIMARY KEY CHECK(singleton), version text NOT NULL
);
