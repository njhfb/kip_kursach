BEGIN;

CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE roles (
    id   SERIAL PRIMARY KEY,
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL
);

CREATE TABLE users (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(255) NOT NULL,
    email         CITEXT       NOT NULL UNIQUE,
    password_hash VARCHAR(255),
    role_id       INTEGER      NOT NULL REFERENCES roles (id) ON DELETE RESTRICT,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_role_id ON users (role_id);

CREATE TABLE images (
    id            SERIAL PRIMARY KEY,
    user_id       INTEGER      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    original_name VARCHAR(255) NOT NULL,
    storage_path  VARCHAR(512) NOT NULL,
    mime_type     VARCHAR(100),
    size_bytes    INTEGER CHECK (size_bytes IS NULL OR size_bytes > 0),
    uploaded_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_images_user_id ON images (user_id);

CREATE TABLE postcards (
    id             SERIAL PRIMARY KEY,
    user_id        INTEGER      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title          VARCHAR(255) NOT NULL,
    body_text      TEXT         NOT NULL,
    cover_image_id INTEGER      REFERENCES images (id) ON DELETE SET NULL,
    is_public      BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_postcards_user_id ON postcards (user_id);
CREATE INDEX idx_postcards_cover_image_id ON postcards (cover_image_id);

CREATE OR REPLACE FUNCTION set_postcards_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_postcards_updated_at
    BEFORE UPDATE ON postcards
    FOR EACH ROW
    EXECUTE PROCEDURE set_postcards_updated_at();

COMMIT;
