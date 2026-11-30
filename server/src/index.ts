import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
import express from 'express';
import cors from 'cors';
import { z } from 'zod';
import { db } from './db.js';
import { createQuotationPdf } from './pdf-service.js';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import nodemailer from 'nodemailer';

const app = express();
const allowedOrigin = process.env.APP_ORIGIN || 'http://localhost:5173';
app.use(cors({ origin: allowedOrigin, credentials: true }));
app.use(express.json({ limit: '5mb' }));

const customerSchema = z.object({
  name: z.string().trim().min(1),
  company: z.string().optional().nullable(),
  phone: z.string().max(13).optional().nullable(),
  email: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  gstin: z.string().max(15).regex(/^[0-9A-Za-z]*$/).optional().nullable(),
  state: z.string().optional().nullable()
});

function customerValues(payload: any) {
  const customer = payload?.customer ?? {};
  const fields = payload?.fields ?? {};
  return {
    name: String(customer.name ?? fields.customer_name ?? '').trim(),
    company: String(customer.company ?? fields.customer_company ?? '').trim(),
    phone: (() => {
      const raw = String(customer.phone ?? fields.customer_phone ?? '').trim();
      if (!raw) return '';
      const digits = raw.replace(/\\D/g, '');
      const national = digits.startsWith('91') && digits.length > 10 ? digits.slice(2, 12) : digits.slice(0, 10);
      return national ? `+91${national}` : '';
    })(),
    email: String(customer.email ?? fields.customer_email ?? '').trim(),
    address: String(customer.address ?? fields.customer_address ?? '').trim(),
    gstin: String(customer.gstin ?? fields.customer_gstin ?? '').trim().toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15),
    state: String(customer.state ?? fields.customer_state ?? '').trim()
  };
}

function upsertCustomer(payload: any): number | null {
  const values = customerValues(payload);
  if (!values.name) return null;

  const existing = db.prepare(`
    SELECT id FROM customers
    WHERE lower(trim(name)) = lower(trim(?))
      AND (COALESCE(phone, '') = ? OR COALESCE(email, '') = ? OR (? = '' AND COALESCE(phone, '') = '' AND COALESCE(email, '') = ''))
    ORDER BY id LIMIT 1
  `).get(values.name, values.phone, values.email, values.phone) as { id: number } | undefined;

  if (existing) {
    db.prepare(`
      UPDATE customers SET
        company = CASE WHEN ? <> '' THEN ? ELSE company END,
        phone = CASE WHEN ? <> '' THEN ? ELSE phone END,
        email = CASE WHEN ? <> '' THEN ? ELSE email END,
        address = CASE WHEN ? <> '' THEN ? ELSE address END,
        gstin = CASE WHEN ? <> '' THEN ? ELSE gstin END,
        state = CASE WHEN ? <> '' THEN ? ELSE state END
      WHERE id = ?
    `).run(
      values.company, values.company, values.phone, values.phone,
      values.email, values.email, values.address, values.address,
      values.gstin, values.gstin, values.state, values.state, existing.id
    );
    return existing.id;
  }

  const result = db.prepare(`
    INSERT INTO customers(name, company, phone, email, address, gstin, state)
    VALUES(@name, @company, @phone, @email, @address, @gstin, @state)
  `).run(values);
  return Number(result.lastInsertRowid);
}

// One-time linking of quotations already saved before customer history was added.
const legacyRows = db.prepare(`
  SELECT id, payload FROM quotations WHERE customer_id IS NULL
`).all() as Array<{ id: number; payload: string }>;
const linkLegacy = db.transaction(() => {
  for (const row of legacyRows) {
    try {
      const payload = JSON.parse(row.payload);
      const customerId = upsertCustomer(payload);
      if (customerId) {
        db.prepare('UPDATE quotations SET customer_id = ? WHERE id = ?').run(customerId, row.id);
      }
    } catch {
      // Keep malformed historical payloads untouched; they can still be accessed by quotation number.
    }
  }
});
linkLegacy();


const scrypt = promisify(crypto.scrypt);
const SESSION_COOKIE = 'quoteflow_session';
const sessionSecret = process.env.SESSION_SECRET || '';
const isProduction = process.env.NODE_ENV === 'production';
const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
const cookieOptions = (maxAge: number) =>
  `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isProduction ? '; Secure' : ''}`;
function readCookie(req: express.Request, name: string): string | undefined {
  const raw = req.headers.cookie || '';
  const item = raw.split(';').map(v => v.trim()).find(v => v.startsWith(`${name}=`));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : undefined;
}
async function passwordHash(password: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scrypt(password, salt, 64) as Buffer;
  return `scrypt$${salt}$${derived.toString('hex')}`;
}
async function verifyPassword(password: string, stored: string) {
  const [scheme, salt, key] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !key) return false;
  const derived = await scrypt(password, salt, 64) as Buffer;
  return crypto.timingSafeEqual(derived, Buffer.from(key, 'hex'));
}
type AuthUser = { id: number; email: string; name: string; role: 'admin' | 'staff' };
declare global {
  namespace Express { interface Request { user?: AuthUser } }
}
const initialAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const initialAdminPassword = process.env.ADMIN_PASSWORD;
if (initialAdminEmail && initialAdminPassword) {
  const found = db.prepare('SELECT id FROM users WHERE email = ?').get(initialAdminEmail);
  if (!found) {
    const hash = await passwordHash(initialAdminPassword);
    db.prepare('INSERT INTO users(email,name,password_hash,role) VALUES(?,?,?,?)')
      .run(initialAdminEmail, 'Administrator', hash, 'admin');
    console.log('Initial QuoteFlow administrator created from environment settings.');
  }
}
const attempts = new Map<string, { count: number; reset: number }>();
function rateLimited(key: string, limit = 8) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.reset < now) { attempts.set(key, { count: 1, reset: now + 15 * 60_000 }); return false; }
  entry.count += 1;
  return entry.count > limit;
}
const mailer = process.env.SMTP_USER && process.env.SMTP_PASS
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    })
  : null;
function publicUser(user: any) {
  return { ...(user.role === 'admin' ? { id: user.id } : {}), email: user.email, name: user.name, role: user.role, active: Boolean(user.active) };
}
async function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return res.status(401).json({ error: 'Please sign in to continue.' });
  const row = db.prepare(`
    SELECT u.id,u.email,u.name,u.role,u.active,s.id AS session_id
    FROM auth_sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>?
  `).get(hashToken(token), Date.now()) as any;
  if (!row || !row.active) {
    if (row?.session_id) db.prepare('DELETE FROM auth_sessions WHERE id=?').run(row.session_id);
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; ${cookieOptions(0)}`);
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
  req.user = { id: row.id, email: row.email, name: row.name, role: row.role };
  next();
}
function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Administrator access required.' });
  next();
}
app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'quotation-manager' }));

// Public authentication endpoints.
app.post('/api/auth/login', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (rateLimited(`login:${ip}`, 10)) return res.status(429).json({ error: 'Too many sign-in attempts. Try again in 15 minutes.' });
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const user = db.prepare('SELECT * FROM users WHERE email=?').get(email) as any;
  if (!user || !user.active || !(await verifyPassword(password, user.password_hash))) {
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }
  const token = crypto.randomBytes(32).toString('hex');
  const lifetime = req.body?.remember ? 30 * 24 * 60 * 60 : 8 * 60 * 60;
  db.prepare('INSERT INTO auth_sessions(user_id,token_hash,expires_at) VALUES(?,?,?)')
    .run(user.id, hashToken(token), Date.now() + lifetime * 1000);
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${token}; ${cookieOptions(lifetime)}`);
  res.json({ user: publicUser(user) });
});
app.post('/api/auth/logout', (req, res) => {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) db.prepare('DELETE FROM auth_sessions WHERE token_hash=?').run(hashToken(token));
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; ${cookieOptions(0)}`);
  res.json({ ok: true });
});
app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(req.user!.id) as any;
  res.json({ user: publicUser(user) });
});
app.post('/api/auth/forgot-password', async (req, res) => {
  const ip = req.ip || 'unknown';
  if (rateLimited(`reset:${ip}`, 5)) return res.status(429).json({ error: 'Please wait before requesting another reset email.' });
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!mailer) return res.status(503).json({ error: 'Password recovery email is not configured. Ask your administrator to complete Gmail SMTP setup.' });
  const user = db.prepare('SELECT id,email,name,active FROM users WHERE email=?').get(email) as any;
  // Same response whether or not the account exists.
  if (user?.active) {
    const token = crypto.randomBytes(32).toString('hex');
    const expiry = Date.now() + 30 * 60_000;
    db.prepare('UPDATE password_reset_tokens SET used_at=CURRENT_TIMESTAMP WHERE user_id=? AND used_at IS NULL').run(user.id);
    db.prepare('INSERT INTO password_reset_tokens(user_id,token_hash,expires_at) VALUES(?,?,?)')
      .run(user.id, hashToken(token), expiry);
    const baseUrl = process.env.APP_ORIGIN || 'http://localhost:5173';
    const link = `${baseUrl}/?reset=${encodeURIComponent(token)}`;
    try { await mailer.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: user.email,
      subject: 'Reset your QuoteFlow password',
      text: `Hello ${user.name},\n\nUse this one-time link to reset your QuoteFlow password within 30 minutes:\n${link}\n\nIf you did not request this, you can ignore this email.`,
      html: `<p>Hello ${String(user.name).replace(/[&<>"]/g, '')},</p><p>Use this one-time link to reset your QuoteFlow password within 30 minutes:</p><p><a href="${link}">Reset password</a></p><p>If you did not request this, ignore this email.</p>`
    }); } catch (error) { console.error('QuoteFlow password-reset email delivery failed. Check SMTP configuration.'); return res.status(502).json({ error: 'Could not deliver the reset email. Check the Gmail SMTP configuration.' }); }
  }
  res.json({ message: 'If an active account exists for that email, password-reset instructions have been sent.' });
});
app.post('/api/auth/reset-password', async (req, res) => {
  const token = String(req.body?.token || '');
  const password = String(req.body?.password || '');
  if (password.length < 12) return res.status(400).json({ error: 'Use a password with at least 12 characters.' });
  const row = db.prepare('SELECT id,user_id FROM password_reset_tokens WHERE token_hash=? AND expires_at>? AND used_at IS NULL')
    .get(hashToken(token), Date.now()) as any;
  if (!row) return res.status(400).json({ error: 'This reset link is invalid or has expired. Request a new one.' });
  const hash = await passwordHash(password);
  const update = db.transaction(() => {
    db.prepare('UPDATE users SET password_hash=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(hash, row.user_id);
    db.prepare('UPDATE password_reset_tokens SET used_at=CURRENT_TIMESTAMP WHERE user_id=?').run(row.user_id);
    db.prepare('DELETE FROM auth_sessions WHERE user_id=?').run(row.user_id);
  });
  update();
  res.json({ message: 'Password updated. Please sign in with your new password.' });
});

// All workspace data routes below this line require a valid server session.
app.use('/api', (req, res, next) => {
  if (req.path === '/health' || req.path.startsWith('/auth/')) return next();
  return requireAuth(req, res, next);
});
app.use('/api/admin', requireAdmin);
app.get('/api/admin/users', (_req, res) => {
  const rows = db.prepare('SELECT id,email,name,role,active,created_at FROM users ORDER BY role,email').all();
  res.json(rows);
});
app.post('/api/admin/users', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const name = String(req.body?.name || '').trim();
  const role = req.body?.role === 'admin' ? 'admin' : 'staff';
  const password = String(req.body?.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || password.length < 12)
    return res.status(400).json({ error: 'Provide a valid email, name and temporary password of at least 12 characters.' });
  try {
    const hash = await passwordHash(password);
    const result = db.prepare('INSERT INTO users(email,name,password_hash,role) VALUES(?,?,?,?)').run(email,name,hash,role);
    res.status(201).json(publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(result.lastInsertRowid)));
  } catch (error: any) {
    if (String(error?.code || '').includes('CONSTRAINT')) return res.status(409).json({ error: 'An account with this email already exists.' });
    res.status(500).json({ error: 'Could not create user.' });
  }
});
app.patch('/api/admin/users/:id', (req, res) => {
  const id = Number(req.params.id);
  const current = db.prepare('SELECT * FROM users WHERE id=?').get(id) as any;
  if (!current) return res.status(404).json({ error: 'User not found.' });
  const role = req.body?.role === 'admin' ? 'admin' : req.body?.role === 'staff' ? 'staff' : current.role;
  const active = typeof req.body?.active === 'boolean' ? Number(req.body.active) : current.active;
  if (id === req.user!.id && (active === 0 || role !== 'admin')) return res.status(400).json({ error: 'You cannot deactivate or demote your own administrator account.' });
  if (current.role === 'admin' && (active === 0 || role !== 'admin')) {
    const admins = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role='admin' AND active=1").get() as any;
    if (admins.count <= 1) return res.status(400).json({ error: 'At least one active administrator must remain.' });
  }
  db.prepare('UPDATE users SET role=?,active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(role,active,id);
  if (!active || role !== current.role) db.prepare('DELETE FROM auth_sessions WHERE user_id=?').run(id);
  res.json(publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(id)));
});
app.post('/api/admin/users/:id/reset-password', async (req, res) => {
  const password = String(req.body?.password || '');
  if (password.length < 12) return res.status(400).json({ error: 'Password must contain at least 12 characters.' });
  const user = db.prepare('SELECT id FROM users WHERE id=?').get(req.params.id) as any;
  if (!user) return res.status(404).json({ error: 'User not found.' });
  const hash = await passwordHash(password);
  db.prepare('UPDATE users SET password_hash=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(hash,user.id);
  db.prepare('DELETE FROM auth_sessions WHERE user_id=?').run(user.id);
  res.json({ ok: true });
});


app.get('/api/customers', (_req, res) => {
  const rows = db.prepare(`
    SELECT
      c.*,
      COUNT(q.id) AS quotation_count,
      MAX(COALESCE(json_extract(q.payload, '$.quote.date'), json_extract(q.payload, '$.fields.quotation_date'), q.created_at)) AS last_quotation_date
    FROM customers c
    LEFT JOIN quotations q ON q.customer_id = c.id
    GROUP BY c.id
    ORDER BY COALESCE(last_quotation_date, c.created_at) DESC, c.name COLLATE NOCASE ASC
  `).all();
  res.json(rows);
});

app.get('/api/customers/:id', (req, res) => {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!customer) return res.status(404).json({ error: 'Customer not found.' });

  const quotations = db.prepare(`
    SELECT id, quotation_ref, status, created_at, payload
    FROM quotations
    WHERE customer_id = ?
    ORDER BY COALESCE(json_extract(payload, '$.quote.date'), json_extract(payload, '$.fields.quotation_date'), created_at) DESC, id DESC
  `).all(req.params.id).map((row: any) => ({
    ...row,
    payload: (() => { try { return JSON.parse(row.payload); } catch { return {}; } })()
  }));

  res.json({ customer, quotations });
});

app.post('/api/customers', (req, res) => {
  const parsed = customerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  try {
    const id = upsertCustomer({ customer: parsed.data });
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    res.status(201).json(customer);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Could not save customer.' });
  }
});

app.put('/api/customers/:id', (req, res) => {
  const parsed = customerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const existing = db.prepare('SELECT id FROM customers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Customer not found.' });
  db.prepare(`
    UPDATE customers SET name=@name, company=@company, phone=@phone, email=@email,
      address=@address, gstin=@gstin, state=@state WHERE id=@id
  `).run({ ...parsed.data, id: Number(req.params.id) });
  res.json(db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id));
});

const productSchema = z.object({
  business_key: z.string().trim().min(1),
  sku: z.string().optional().nullable(),
  description: z.string().trim().min(1),
  hsn: z.string().optional().nullable(),
  unit: z.string().default('Nos'),
  unit_price: z.union([z.string(), z.number()]).transform(String),
  gst_rate: z.union([z.string(), z.number()]).transform(String)
});

app.get('/api/products', (req, res) => {
  const businessKey = String(req.query.business_key || '').trim();
  if (!businessKey) return res.status(400).json({ error: 'business_key is required.' });
  const includeInactive = req.query.include_inactive === '1';
  const rows = db.prepare(`
    SELECT * FROM products
    WHERE business_key = ? ${includeInactive ? '' : 'AND active = 1'}
    ORDER BY description COLLATE NOCASE
  `).all(businessKey);
  res.json(rows);
});

app.post('/api/products', (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  try {
    const result = db.prepare(`
      INSERT INTO products(business_key, sku, description, hsn, unit, unit_price, gst_rate)
      VALUES(@business_key, @sku, @description, @hsn, @unit, @unit_price, @gst_rate)
    `).run({ ...parsed.data, sku: parsed.data.sku || null, hsn: parsed.data.hsn || null });
    res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(result.lastInsertRowid));
  } catch (error: any) {
    if (String(error?.code || '').includes('CONSTRAINT')) return res.status(409).json({ error: 'This SKU already exists in this business catalogue.' });
    res.status(500).json({ error: error instanceof Error ? error.message : 'Could not save product.' });
  }
});

app.put('/api/products/:id', (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const existing = db.prepare('SELECT id FROM products WHERE id = ? AND business_key = ?')
    .get(req.params.id, parsed.data.business_key);
  if (!existing) return res.status(404).json({ error: 'Product not found in this business catalogue.' });
  try {
    db.prepare(`
      UPDATE products SET sku=@sku, description=@description, hsn=@hsn, unit=@unit,
        unit_price=@unit_price, gst_rate=@gst_rate, updated_at=CURRENT_TIMESTAMP
      WHERE id=@id AND business_key=@business_key
    `).run({ ...parsed.data, sku: parsed.data.sku || null, hsn: parsed.data.hsn || null, id: Number(req.params.id) });
    res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id));
  } catch (error: any) {
    if (String(error?.code || '').includes('CONSTRAINT')) return res.status(409).json({ error: 'This SKU already exists in this business catalogue.' });
    res.status(500).json({ error: error instanceof Error ? error.message : 'Could not update product.' });
  }
});

app.patch('/api/products/:id', (req, res) => {
  const schema = z.object({ business_key: z.string().trim().min(1), active: z.union([z.literal(0), z.literal(1)]) }).safeParse(req.body);
  if (!schema.success) return res.status(400).json({ error: schema.error.flatten() });
  const result = db.prepare(`
    UPDATE products SET active = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND business_key = ?
  `).run(schema.data.active, req.params.id, schema.data.business_key);
  if (!result.changes) return res.status(404).json({ error: 'Product not found in this business catalogue.' });
  res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id));
});

app.get('/api/quotations', (_req, res) => {
  res.json(db.prepare(`
    SELECT id, quotation_ref, customer_id, status, created_at, updated_at
    FROM quotations ORDER BY id DESC
  `).all());
});

app.post('/api/quotations', (req, res) => {
  const schema = z.object({
    quotation_ref: z.string().trim().min(1),
    customer_id: z.number().optional(),
    payload: z.record(z.string(), z.any())
  }).safeParse(req.body);
  if (!schema.success) return res.status(400).json({ error: schema.error.flatten() });

  try {
    const createOrUpdate = db.transaction(() => {
      const customerId = schema.data.customer_id ?? upsertCustomer(schema.data.payload);
      const existing = db.prepare('SELECT id, status FROM quotations WHERE quotation_ref = ?')
        .get(schema.data.quotation_ref) as { id: number; status: string } | undefined;
      if (existing) {
        db.prepare(`
          UPDATE quotations
          SET customer_id = ?, payload = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(customerId, JSON.stringify(schema.data.payload), existing.id);
        return { id: existing.id, customer_id: customerId, updated: true, status: existing.status };
      }
      const result = db.prepare(`
        INSERT INTO quotations(quotation_ref, customer_id, payload)
        VALUES(?, ?, ?)
      `).run(schema.data.quotation_ref, customerId, JSON.stringify(schema.data.payload));
      return { id: Number(result.lastInsertRowid), customer_id: customerId, updated: false, status: 'draft' };
    });
    const saved = createOrUpdate();
    res.status(saved.updated ? 200 : 201).json({ ...saved, quotation_ref: schema.data.quotation_ref });
  } catch (error: any) {
    if (String(error?.code || '').includes('CONSTRAINT')) {
      return res.status(409).json({ error: 'Quotation number already exists.' });
    }
    res.status(500).json({ error: error instanceof Error ? error.message : 'Could not save quotation.' });
  }
});

app.get('/api/quotations/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM quotations WHERE id = ?').get(req.params.id) as any;
  if (!row) return res.status(404).json({ error: 'Quotation not found.' });
  res.json({ ...row, payload: JSON.parse(row.payload) });
});

app.put('/api/quotations/:id', (req, res) => {
  const schema = z.object({
    quotation_ref: z.string().trim().min(1),
    payload: z.record(z.string(), z.any())
  }).safeParse(req.body);

  if (!schema.success) {
    return res.status(400).json({ error: schema.error.flatten() });
  }

  try {
    const update = db.transaction(() => {
      const existing = db.prepare(
        'SELECT id, quotation_ref, status FROM quotations WHERE id = ?'
      ).get(req.params.id) as {
        id: number;
        quotation_ref: string;
        status: string;
      } | undefined;

      if (!existing) throw new Error('Quotation not found.');
      if (existing.quotation_ref !== schema.data.quotation_ref) {
        throw new Error('The original quotation number cannot be changed.');
      }

      const customerId = upsertCustomer(schema.data.payload);
      db.prepare(`
        UPDATE quotations
        SET customer_id = ?, payload = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(customerId, JSON.stringify(schema.data.payload), existing.id);

      return existing;
    });

    const saved = update();
    res.json({
      id: saved.id,
      quotation_ref: saved.quotation_ref,
      status: saved.status,
      updated: true
    });
  } catch (error: any) {
    const message = error instanceof Error ? error.message : 'Could not update quotation.';
    if (String(error?.code || '').includes('CONSTRAINT')) {
      return res.status(409).json({ error: 'Quotation number already exists.' });
    }
    return res.status(message === 'Quotation not found.' ? 404 : 400).json({ error: message });
  }
});

app.post('/api/quotations/:id/pdf', async (req, res) => {
  try {
    const row = db.prepare(
      'SELECT id, payload FROM quotations WHERE id = ?'
    ).get(req.params.id) as { id: number; payload: string } | undefined;

    if (!row) return res.status(404).json({ error: 'Quotation not found.' });

    // Generate first. Only a successful PDF export changes the quotation to Accepted.
    const bytes = await createQuotationPdf(JSON.parse(row.payload));

    db.prepare(`
      UPDATE quotations
      SET status = 'accepted', updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(row.id);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="quotation.pdf"');
    res.send(Buffer.from(bytes));
  } catch (error) {
    res.status(422).json({
      error: error instanceof Error ? error.message : 'PDF generation failed.'
    });
  }
});

app.listen(4000, () => console.log('Quotation API running at http://localhost:4000'));
