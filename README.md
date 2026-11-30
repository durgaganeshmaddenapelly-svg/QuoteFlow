# QuoteFlow

**QuoteFlow** is a quotation-management web application built with React, TypeScript, Node.js, Express and SQLite. The uploaded project source includes quotation creation and history, customer records, a business-specific product catalogue, PDF generation, and administrator/staff authentication.

## Features present in the source

- Sign-in and sign-out using server-managed sessions.
- Administrator and staff roles; administrator-only user-management endpoints.
- Password recovery by email when SMTP is configured.
- Customer directory with quotation history.
- Product catalogue partitioned by `business_key`, with SKU, HSN, unit, price, GST rate and active status.
- Quotation storage with a unique `quotation_ref`, customer association, JSON payload and status.
- PDF generation using PDF templates and `pdf-lib`.
- SQLite persistence with foreign-key enforcement and WAL journaling.

## Technology stack

| Area | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite |
| UI icons | Lucide React |
| Backend | Node.js, Express 4, TypeScript |
| Database | SQLite, better-sqlite3 |
| PDF | pdf-lib |
| Calculations | decimal.js |
| Validation | Zod |
| Authentication | Node.js crypto (`scrypt`, SHA-256 token hashing), HttpOnly cookies |
| Email | Nodemailer, SMTP (Gmail-compatible configuration) |
| Configuration | dotenv |
| Development | npm workspaces, tsx, concurrently, Git |

## Repository layout

```text
Quote-Flow/
├── client/                 # React + TypeScript frontend
├── server/
│   ├── src/
│   │   ├── db.ts           # SQLite schema and migrations
│   │   ├── index.ts        # Express API and authentication
│   │   ├── pdf-service.ts  # PDF creation
│   │   └── template-fields.ts
│   ├── templates/          # Main and continuation PDF/DOCX templates
│   └── .env                # Local secrets; do not commit
├── package.json            # npm workspaces and root scripts
└── .gitignore
```

## Local setup

Requirements: a supported Node.js release, npm, and Git.

```bash
npm install
npm run dev
```

The root `dev` script starts the server and client concurrently. The frontend workspace also provides:

```bash
npm run build --workspace=client
```

The source configures the API on the local server and the frontend development server. Check `client/src/App.tsx` and `server/src/index.ts` for the current local URLs before deploying.

## Environment configuration

Create `server/.env` locally. Never commit it.

```env
NODE_ENV=development
APP_ORIGIN=http://localhost:5173
SESSION_SECRET=replace-with-a-long-random-secret
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=replace-with-a-strong-password

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-gmail-address@gmail.com
SMTP_PASS=your-google-app-password
SMTP_FROM=QuoteFlow <your-gmail-address@gmail.com>
```

The first administrator is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD` only when that email does not already exist in the users table. Changing these environment values later does not overwrite an existing account's password. Password recovery requires SMTP configuration.

## Database overview

SQLite database file: `quotation-manager.sqlite` (created by the server; keep it out of source control).

- `customers`: customer contact and billing details.
- `products`: catalogue products; `business_key` partitions products by business. A partial unique index prevents duplicate non-empty SKUs within the same business key.
- `quotations`: unique quotation reference, optional customer link, serialized payload, status and timestamps.
- `users`: account email, display name, password hash, role and active flag.
- `auth_sessions`: hashed session tokens and expiry.
- `password_reset_tokens`: hashed one-time reset tokens, expiry and used timestamp.

The database module enables SQLite WAL mode and foreign keys. It also contains migrations for older product tables and quotation customer links. Back up the database before upgrading.

## API surface

All workspace routes require a valid authenticated session. `/api/health` and the `/api/auth/*` routes are treated separately by the authentication middleware.

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | `/api/auth/login` | Sign in |
| POST | `/api/auth/logout` | Sign out |
| GET | `/api/auth/me` | Current session user |
| POST | `/api/auth/forgot-password` | Request reset email |
| POST | `/api/auth/reset-password` | Redeem reset token |
| GET | `/api/admin/users` | List users (admin only) |
| POST | `/api/admin/users` | Create user (admin only) |
| PATCH | `/api/admin/users/:id` | Change role/active state (admin only) |
| POST | `/api/admin/users/:id/reset-password` | Admin password reset |
| GET/POST | `/api/customers` | List/create customers |
| GET/PUT | `/api/customers/:id` | Read/update customer |
| GET/POST | `/api/products` | List/create products |
| PUT/PATCH | `/api/products/:id` | Update/archive or change product state |
| GET/POST | `/api/quotations` | List/create quotations |
| GET/PUT | `/api/quotations/:id` | Read/update quotation |
| POST | `/api/quotations/:id/pdf` | Generate quotation PDF |

Consult `server/src/index.ts` for request validation, response shapes and exact route behaviour.

## Security and data handling

- Passwords are hashed with Node.js `scrypt`; session and reset tokens are stored as SHA-256 hashes.
- Session cookies are HttpOnly and SameSite=Lax; the Secure attribute is enabled in production.
- Login and reset requests have in-memory rate limits.
- Admin routes use server-side role checks.
- Keep `.env`, database files, customer records, generated private documents and credentials out of Git.
- Use HTTPS and a strong random `SESSION_SECRET` in production.
- Review deployment CORS, cookie, backup, SMTP and database-access settings before exposing the app publicly.

## Copyright and attribution

Copyright (c) 2026 Durga Ganesh. All rights reserved in the original QuoteFlow work, subject to the permissions granted by the MIT License in `LICENSE`.

QuoteFlow is made available under the MIT License. You may use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the software, provided that the copyright notice and the license text are included in all copies or substantial portions of the Software.

**Attribution requested:** If you use or adapt QuoteFlow, please credit the original project as:

> QuoteFlow — originally created by Durga Ganesh.

The visible credit is requested as a courtesy. The binding attribution condition under the MIT License is preservation of the copyright and license notice.
