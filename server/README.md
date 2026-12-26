# Nemo optional self-host sync server

Nemo works fully without this — per-device private by default. This is an
option if Ahmed wants accounts + sync he controls.

Run: `node server/sync-server.js` (env: `PORT`, `NEMO_SYNC_DIR`).
Endpoints: `GET /health`, `POST /register`, `POST /login`,
`GET /sync`, `PUT /sync` (Bearer token; key-free Nemo bundles only —
bundles containing api-key/password/secret fields are rejected).
Passwords are scrypt-hashed; tokens are hashed at rest; each user can
only read their own bundle. Put it behind HTTPS before real use.
