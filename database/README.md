# Database

TuitionConnect uses PostgreSQL with native parameterised SQL.

- Migrations live in `database/migrations`
- The runner is `npm run db:migrate`
- Seed data is applied with `npm run db:seed`
- The first admin is created with `npm run bootstrap:admin`

Setup, backup and restore steps are in `DATABASE_SETUP.md`.

Do not reset or drop unrelated databases on a shared local server.
