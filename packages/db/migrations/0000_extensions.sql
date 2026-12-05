-- Extensions must exist before tables that use them (trigram index on jobs).
CREATE EXTENSION IF NOT EXISTS pg_trgm;
