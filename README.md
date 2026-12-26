# TuitionConnect

**The Right Teacher. The Right Learning Journey.**

TuitionConnect is an online tuition marketplace. Parents request tuition, administrators assign verified teachers, parents pay the monthly fee by UPI, and teachers conduct classes after an administrator verifies the payment. The platform keeps a configurable commission and records the remaining teacher payable amount.

## Stack

- Frontend: React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query
- Backend: Node.js, Express, TypeScript, PostgreSQL (`pg`), Socket.IO, node-cron
- Testing: Vitest, React Testing Library, Supertest, Playwright

MongoDB, Firebase, Supabase, Prisma and Drizzle are not used.

## Prerequisites

- Node.js 20+
- PostgreSQL 15+ running locally

## Installation

1. Copy the environment contract and fill in local values:

```bash
copy .env.example .env
```

2. Create a dedicated database and role. Do not reuse unrelated databases. See `DATABASE_SETUP.md`.

3. Install dependencies:

```bash
npm install
```

4. Apply migrations, seed catalogue data, and bootstrap the first admin:

```bash
npm run db:migrate
npm run db:seed
npm run bootstrap:admin
```

Public registration cannot create admin accounts.

## Run the project

```bash
npm run dev
```

- Frontend: http://localhost:5180
- Backend health: http://localhost:4100/api/health

To run the production build locally:

```bash
npm run build
npm start
```

The API then serves `client/dist` from the configured `PORT`. Keep `COOKIE_SECURE=false` for plain HTTP. Set it to `true` only behind HTTPS.

## Useful commands

```bash
npm run typecheck
npm run test
npm run build
npm run test:e2e
```

## Documentation

- `PROJECT_PROGRESS.md` — current status
- `DEPLOYMENT.md` — production deployment
- `API_DOCUMENTATION.md` — HTTP API
- `DATABASE_SETUP.md` — PostgreSQL, backups and restore
- `docs/architecture.md` — design decisions

## Security notes

- Passwords are hashed with bcrypt
- Sessions use HTTP-only cookies
- Mutating API requests require a CSRF token
- Role checks and resource ownership are enforced on the server
- Secrets belong in `.env` and must never be committed

## Payments and video

Parents pay by manual UPI. The UPI ID and commission live in admin settings. A payment screenshot is proof for review. The subscription becomes active only after an administrator records the matching bank reference. Teacher payouts are marked paid only after a transfer reference is recorded.

Online classes use unique Jitsi Meet rooms. Public `meet.jit.si` rooms are not JWT-protected. Email is sent only when SMTP is configured. WhatsApp is not connected.
