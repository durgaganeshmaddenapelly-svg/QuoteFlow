# QuoteFlow — Detailed Project Manual

This is the Markdown companion to `QuoteFlow-Detailed-Project-Manual.docx`.

## 1. Purpose
QuoteFlow is a browser-based quotation-management application built from React/TypeScript, Express/TypeScript, SQLite and pdf-lib. This manual documents the uploaded source archive and does not certify production readiness.

## 2. Technology stack
- Frontend: React 18, TypeScript, Vite, Lucide React
- Backend: Node.js, Express 4, TypeScript
- Database: SQLite, better-sqlite3
- PDF: pdf-lib
- Calculations: decimal.js
- Validation: Zod
- Authentication: Node crypto scrypt, SHA-256 token hashes, HttpOnly cookies
- Email: Nodemailer and SMTP
- Configuration: dotenv
- Development: npm workspaces, tsx, concurrently, Git

## 3. Main source layout
- `client/`: React user interface
- `server/src/db.ts`: SQLite schema and migrations
- `server/src/index.ts`: Express API, auth middleware and routes
- `server/src/pdf-service.ts`: PDF generation
- `server/src/template-fields.ts`: PDF template field configuration
- `server/templates/`: main and continuation templates

## 4. Functional modules
- Authentication: login, logout, session lookup
- Admin/staff management: create users, change role/active status, reset password
- Password recovery: one-time reset links by SMTP, 30-minute expiry
- Customers: customer directory and customer-to-quotation links
- Products: business-key-scoped catalogue with SKU, HSN, unit, price, GST and active state
- Quotations: unique quotation reference, customer association, JSON payload, status and timestamps
- PDF: generation endpoint backed by pdf-lib and template files

## 5. Database tables
`customers`, `products`, `quotations`, `users`, `auth_sessions`, `password_reset_tokens`.

SQLite uses WAL journaling and foreign keys. The database source includes migrations for legacy product `business_key` and quotation `customer_id` fields.

## 6. API route inventory
| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | `/api/auth/login` | Sign in |
| POST | `/api/auth/logout` | Sign out |
| GET | `/api/auth/me` | Current session |
| POST | `/api/auth/forgot-password` | Request reset |
| POST | `/api/auth/reset-password` | Redeem reset token |
| GET/POST/PATCH | `/api/admin/users...` | Admin user management |
| GET/POST | `/api/customers` | List/create customers |
| GET/PUT | `/api/customers/:id` | Read/update customer |
| GET/POST | `/api/products` | List/create products |
| PUT/PATCH | `/api/products/:id` | Update product/state |
| GET/POST | `/api/quotations` | List/create quotations |
| GET/PUT | `/api/quotations/:id` | Read/update quotations |
| POST | `/api/quotations/:id/pdf` | Generate PDF |

All workspace routes require a valid session; admin routes also require the admin role. See `server/src/index.ts` for exact schemas and response contracts.

## 7. Setup
```bash
npm install
npm run dev
npm run build --workspace=client
```

Create `server/.env` with appropriate `APP_ORIGIN`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SMTP_*` values and a strong secret for deployment. Never commit `.env`.

## 8. Security and operations
Passwords use scrypt; session/reset tokens are hashed. Cookies are HttpOnly and SameSite=Lax, with Secure in production. Login/reset attempts are rate-limited in process memory. Back up SQLite before upgrades. Exclude `.env`, SQLite, customer data and secrets from Git.

## 9. Release checklist
- Clean install and client build
- Verify health endpoint
- Test admin/staff permissions
- Test SMTP password recovery
- Test customer/product/quotation CRUD
- Test PDF generation and continuation pages
- Verify environment and database files are excluded from Git

## 10. Documentation boundary
The project archive does not define an automated test script. This manual is source-derived; it does not claim a full production test.
