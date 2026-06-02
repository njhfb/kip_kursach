BEGIN;

INSERT INTO roles (code, name) VALUES
    ('admin',  'Администратор'),
    ('editor', 'Автор'),
    ('viewer', 'Гость');

INSERT INTO users (name, email, role_id, password_hash) VALUES
    ('Гость', 'guest@local', (SELECT id FROM roles WHERE code = 'viewer'), NULL);

COMMIT;
