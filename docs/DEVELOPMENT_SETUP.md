# Quoteflow — Windows development setup

## Required software
1. Visual Studio Code
2. Node.js LTS (includes npm)
3. Git for Windows
4. LibreOffice (needed for DOCX-to-PDF conversion and visual template checks)

Optional: Google Chrome or Microsoft Edge for browser testing.

## Open the project
1. Extract the project ZIP to a simple path, e.g. `C:\Projects\quoteflow`.
2. Open VS Code → File → Open Folder → select `quoteflow`.
3. Open Terminal → New Terminal.
4. Run `node -v` and `npm -v`. If either command is not recognised, install Node.js LTS and restart VS Code.
5. Run `npm install` once from the project root.
6. Run `npm run dev` from the project root.
7. Open `http://localhost:5173` in your browser. API health check: `http://localhost:4000/api/health`.

## Main folders
- `client/` — React + TypeScript user interface.
- `server/` — Express API, SQLite database and quotation/PDF services.
- `templates/businesses/` — each business's uploaded master templates.
- `uploads/` — temporary user-uploaded files during development.
- `exports/` — generated quotation files during development.
- `docs/` — setup notes and technical documentation.
- `tests/` — calculation, template and PDF pagination tests.

## Confirmed Tejaswini Electronics templates
- `templates/businesses/tejaswini-electronics/first-page-master.docx`
- `templates/businesses/tejaswini-electronics/continuation-page-master.pdf`

Treat these as source masters. Do not edit them directly; generate working copies when filling quotation data.

## Useful VS Code extensions
- ESLint
- Prettier - Code formatter
- ES7+ React/Redux/React-Native snippets (optional)
- SQLite Viewer (optional, for inspecting the local database)

## Notes
- This is a development prototype, not a production-ready system.
- Do not commit real customer data, passwords, API keys, generated quotations or uploaded customer files.
- The login screen is currently a UI demonstration, not real authentication.
