# CampusFind — Lost and Found Management System

CSE5531 / CSE362c Web Development course project.

## Stack
HTML5, CSS3, Vanilla JavaScript, Node.js, Express.js, SQLite.

## Requirements
Node.js 22 LTS and npm.

## Run
```bash
npm install
Copy-Item .env.example .env  # PowerShell
# On macOS/Linux: cp .env.example .env
```
Set a unique `SESSION_SECRET` (at least 32 random characters) and change the default admin password in `.env` before sharing the project. Never commit `.env` or the `data/` folder. Then:
```bash
npm start
```
Open http://localhost:3000. SQLite data is stored in `./data/lost-found.sqlite` and survives server restarts.

## Local demo admin
On first database initialization:
- Email: `admin@lostfound.local`
- Password: `Admin12345!`

Change the credentials in `.env` before initializing a shared/demo copy. Never commit `.env`.

## Journeys
- **J1 Browse:** GET `/api/items` supports `q`, `type`, `category`, and `status`; GET `/api/items/:id` shows details.
- **J2 Create:** authenticated users POST `/api/items`; server validates fields and stores the report in SQLite.
- **J3 Review:** authenticated Admin reviews claims, approves/rejects, updates status, archives reports, and can permanently delete if required.

## API
| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| POST | `/api/auth/logout` | Session |
| GET | `/api/auth/me` | Public |
| GET | `/api/items` | Public |
| GET | `/api/items/:id` | Public |
| POST | `/api/items` | Authenticated |
| POST | `/api/items/:id/claims` | Authenticated |
| GET | `/api/admin/claims` | Admin |
| PATCH | `/api/admin/claims/:id` | Admin |
| PATCH | `/api/admin/items/:id/status` | Admin |
| POST | `/api/admin/items/:id/archive` | Admin |
| DELETE | `/api/admin/items/:id` | Admin |

## Verification
See `docs/TEST-PLAN.md`. Run `npm test`. Planned/manual tests are not evidence until executed and recorded. Capture actual UI, HTTP, database, validation, quality and security evidence; screenshots alone are insufficient.

## Important limitation
The default Express session store is in-memory and intended for this local course demonstration, not production. The application data itself is persisted in SQLite.


## Security notes
- Passwords are stored as bcrypt hashes; raw passwords are never stored.
- Admin endpoints enforce server-side authentication and role checks.
- Session cookies use HttpOnly and SameSite=Strict. HTTPS is required when `NODE_ENV=production`.
- The default Express MemoryStore is for local coursework/demo use only; use a persistent session store for deployment.
- The development session secret is randomly generated per server start if `.env` is not configured; existing sessions will expire on restart.
- The seeded admin account is for local setup only. Change its password before sharing or deploying.

## Automated tests
Run `npm test`. Tests cover validation boundaries and database-level claim approval constraints. Manual API/security checks are still required; passing automated tests does not replace them.
