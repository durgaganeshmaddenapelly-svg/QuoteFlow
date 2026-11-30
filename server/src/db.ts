import Database from 'better-sqlite3';

export const db = new Database('quotation-manager.sqlite');
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  company TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  gstin TEXT,
  state TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  business_key TEXT NOT NULL DEFAULT 'Tejaswini Electronics',
  sku TEXT,
  description TEXT NOT NULL,
  hsn TEXT,
  unit TEXT DEFAULT 'Nos',
  unit_price TEXT NOT NULL,
  gst_rate TEXT NOT NULL,
  active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS quotations (
  id INTEGER PRIMARY KEY,
  quotation_ref TEXT UNIQUE NOT NULL,
  customer_id INTEGER REFERENCES customers(id),
  payload TEXT NOT NULL,
  status TEXT DEFAULT 'draft',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);

const productColumns = db.prepare('PRAGMA table_info(products)').all() as Array<{ name: string }>;
if (!productColumns.some(column => column.name === 'business_key')) {
  db.exec(`
    ALTER TABLE products RENAME TO products_legacy;
    CREATE TABLE products (
      id INTEGER PRIMARY KEY,
      business_key TEXT NOT NULL DEFAULT 'Tejaswini Electronics',
      sku TEXT,
      description TEXT NOT NULL,
      hsn TEXT,
      unit TEXT DEFAULT 'Nos',
      unit_price TEXT NOT NULL,
      gst_rate TEXT NOT NULL,
      active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    INSERT INTO products(id, business_key, sku, description, hsn, unit, unit_price, gst_rate, active)
    SELECT id, 'Tejaswini Electronics', sku, description, hsn, unit, unit_price, gst_rate, active
    FROM products_legacy;
    DROP TABLE products_legacy;
  `);
}
db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_products_business_sku
  ON products(business_key, sku COLLATE NOCASE)
  WHERE sku IS NOT NULL AND trim(sku) <> '';
  CREATE INDEX IF NOT EXISTS idx_products_business_description
  ON products(business_key, description COLLATE NOCASE);
`);

const quotationColumns = db.prepare("PRAGMA table_info(quotations)").all() as Array<{ name: string }>;
if (!quotationColumns.some(column => column.name === 'customer_id')) {
  db.exec('ALTER TABLE quotations ADD COLUMN customer_id INTEGER REFERENCES customers(id)');
}
db.exec('CREATE INDEX IF NOT EXISTS idx_quotations_customer_id ON quotations(customer_id)');
db.exec('CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name COLLATE NOCASE)');


// Authentication and account-management tables. Existing quotation data is untouched.
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','staff')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS auth_sessions (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expiry ON auth_sessions(expires_at);
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  used_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);
