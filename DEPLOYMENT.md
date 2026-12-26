# Deployment

Do not publish this application publicly until the owner explicitly approves a deployment.

## Build

```bash
npm install
npm run build
```

The API compiles to `server/dist`. The client compiles to `client/dist`.

## Environment

Copy `.env.example` to a secret store or a server `.env` that is not committed.

Required:

- `NODE_ENV=production`
- `PORT`
- `CLIENT_ORIGIN` — the public frontend origin
- `DATABASE_URL`
- `SESSION_SECRET` — a long random value
- `COOKIE_SECURE=true` when the site is served over HTTPS
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME` for the one-time bootstrap
- `BCRYPT_ROUNDS`
- `PAYMENTS_LIVE=true`
- `PAYMENT_PROVIDER=manual_upi`
- `VIDEO_ENABLED=true`
- `VIDEO_PROVIDER=jitsi`
- `JITSI_DOMAIN`
- `UPLOAD_DIR` — a private directory outside the public web root

Optional:

- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE`
- `WHATSAPP_ENABLED=false` until an official WhatsApp provider is configured

Never put these values in frontend code. The React app talks only to `/api`.

## Server

1. Apply migrations and seed catalogue data:

```bash
npm run db:migrate
npm run db:seed
npm run bootstrap:admin
```

2. Start the API:

```bash
npm run start -w server
```

3. Confirm `GET /api/health` returns `database: connected`.

The API serves JSON, authenticated file downloads, Socket.IO, and the built React app from `client/dist` when that folder exists. Start it with `npm start`. Set `CLIENT_ORIGIN` to the public site origin so CORS and cookies match. Set `COOKIE_SECURE=true` only when the site is served over HTTPS.

A reverse proxy can still sit in front:

- `/` → the Node process, or the static `client/dist` files
- `/api` and `/socket.io` → the Node process

## Frontend

Build with `npm run build -w client`. Serve `client/dist` as a single-page app and fall back to `index.html` for client routes. The Vite dev proxy is only for local development.

## Database

Use the steps in `DATABASE_SETUP.md`. Take a `pg_dump` before each production migration. Restore with `pg_restore` into a dedicated database.

## Storage

Uploads are stored on disk under `UPLOAD_DIR`. The directory must not be publicly listable. Downloads go through `GET /api/files/:id`, which checks the signed-in user. Allowed uploads are PDF, Word and images up to 5 MB.

## Jobs

`node-cron` starts with the API process. Jobs record a row in `scheduled_job_runs` so a second process in the same hour does not repeat the same run. Run one API instance, or accept that only the first instance claims each job key.

Jobs cover subscription expiry, class reminders, payment reminders, homework deadlines, renewal reminders, the monthly collections report, and nightly cleanup of expired sessions and tokens. They never activate a subscription without a verified payment.

## Logging

The process logs startup failures and email delivery failures to stdout. Financial changes are written to `audit_logs` and `financial_ledger_entries`.

## What is not production-complete without extra setup

- SMTP email delivery
- WhatsApp delivery
- JWT-protected Jitsi rooms
- Automatic bank verification or automatic teacher payouts
- A separate object-storage service for uploads
