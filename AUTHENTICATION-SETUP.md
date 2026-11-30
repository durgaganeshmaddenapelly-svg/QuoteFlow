# QuoteFlow — Gmail authentication and team access update

This update is based on the uploaded `Quote-Flow.zip`. It preserves the existing quotation, customer, product catalogue and PDF code, and adds backend authentication.

## Install safely

1. Stop both QuoteFlow terminals.
2. Make a backup of your current `C:\projects\Quote-Flow` folder and especially `server\quotation-manager.sqlite`.
3. Copy the files in this package into the matching locations in your project. Do not copy `node_modules`.
4. In a terminal at `C:\projects\Quote-Flow`, install the two new server dependencies:

   `npm install --workspace=server`

5. Copy `server\.env.example` to `server\.env` and fill in the values below.
6. Start the backend and frontend as usual.

## Gmail App Password

1. Sign in to the Gmail account that will send QuoteFlow reset emails.
2. Enable Google 2-Step Verification.
3. Open Google Account → Security → App passwords and create an app password.
4. Put that 16-character app password in `SMTP_PASS` in `server\.env`. Do not use your normal Gmail password and do not send the App Password in chat.

## Environment setup

- `ADMIN_EMAIL`: initial administrator email.
- `ADMIN_PASSWORD`: initial administrator password (minimum 12 characters recommended). The initial admin is created only if that email does not already exist; changing this value later does not overwrite the stored password.
- `SESSION_SECRET`: long random secret. Keep it private.
- `APP_ORIGIN`: exact frontend origin. Local default is `http://localhost:5173`.
- `SMTP_USER`, `SMTP_PASS`: Gmail account and Google App Password.

The first admin is created at backend startup when `ADMIN_EMAIL` and `ADMIN_PASSWORD` are present. Existing quotation data is not deleted or migrated. Once the first admin exists, remove or rotate the bootstrap password in the environment file; account password changes are managed through QuoteFlow.

## New functionality

- Real server-side sign-in; no more accepting arbitrary non-empty credentials.
- HttpOnly session cookie, 8-hour default session or 30 days with Remember me.
- Logout revokes the server session.
- Forgot-password email with a single-use 30-minute reset link.
- Passwords hashed with scrypt; reset links stored only as SHA-256 hashes.
- Admin-only User management page to create staff/admin accounts, change roles and deactivate/reactivate accounts.
- Admin-only API routes for account listing and management.
- All existing `/api` workspace data routes require an authenticated session.
- Admin IDs are only returned by the admin user-management endpoint.

## Important deployment note

This is intended for local development first. Before exposing QuoteFlow publicly, use HTTPS, set `NODE_ENV=production`, set `APP_ORIGIN` to the real HTTPS frontend origin, configure a strong `SESSION_SECRET`, and review backup and deployment security. The current API uses localhost URLs in the frontend and should be configured for the actual deployment origin before production.

## First sign-in

Use the `ADMIN_EMAIL` and `ADMIN_PASSWORD` you configured in `server\.env`. Then open **User management** in the sidebar to add staff accounts. Staff accounts cannot access the admin user-management endpoints.
