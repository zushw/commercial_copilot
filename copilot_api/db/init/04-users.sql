-- Who can sign in. Kept apart from the data: copilot_reader, which runs the model's SQL, has no access.
CREATE TABLE users (
    id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email          text NOT NULL UNIQUE,
    password_hash  text NOT NULL,
    role           text NOT NULL CHECK (role IN ('PORTFOLIO_MANAGER', 'ADMIN')),
    manager_id     integer REFERENCES managers (id),
    CHECK ((role = 'PORTFOLIO_MANAGER') = (manager_id IS NOT NULL))
);

-- The API uses this role only to sign in and to create users. Local password.
CREATE ROLE copilot_auth LOGIN PASSWORD 'copilot_auth';
GRANT SELECT, INSERT ON users TO copilot_auth;

-- Demo accounts for the local environment only. All use the password: copilot-demo-2026
INSERT INTO users (email, password_hash, role, manager_id) VALUES
    ('ana@example.com', '$argon2id$v=19$m=65536,t=3,p=4$Eqe6FZo207rvxmOoiKeIHA$XMPwyNfHbg5db4ojQCQuRfT3RJ3xWOoMdf4phhBWtDw', 'PORTFOLIO_MANAGER', 1),
    ('carla@example.com', '$argon2id$v=19$m=65536,t=3,p=4$PYl9TFIhJNk0ZWqZhAiZyw$dGlOJdio6UpM87PO8UPe9aLWxoevr4MEbiPiHhAKDc0', 'PORTFOLIO_MANAGER', 3),
    ('admin@example.com', '$argon2id$v=19$m=65536,t=3,p=4$cy9pJOK7LDNuSMxkZv02UQ$1t0l12nKLEfaq0e0Ar7YnburjuIzz3A2NbsqMH6ZC2Y', 'ADMIN', NULL);
