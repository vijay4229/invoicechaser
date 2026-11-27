import Database from "better-sqlite3";
import crypto from "node:crypto";

const db = new Database(process.env.DB_PATH || "data.db");
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  mcp_token TEXT UNIQUE NOT NULL,
  session TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS invoices(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  public_id TEXT UNIQUE NOT NULL,
  client_name TEXT NOT NULL,
  client_email TEXT,
  items TEXT NOT NULL,
  currency TEXT DEFAULT 'INR',
  due_date TEXT NOT NULL,
  notes TEXT,
  status TEXT DEFAULT 'sent',
  viewed_at TEXT,
  paid_at TEXT,
  last_reminder_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS reminders(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL,
  message TEXT NOT NULL,
  source TEXT NOT NULL,
  delivered INTEGER DEFAULT 0,
  sent_at TEXT DEFAULT CURRENT_TIMESTAMP
);`);

export const rid = (n = 8) => crypto.randomBytes(n).toString("hex");
export function hashPw(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  return salt + ":" + crypto.scryptSync(pw, salt, 32).toString("hex");
}
export function checkPw(pw, stored) {
  const [salt, h] = stored.split(":");
  const x = crypto.scryptSync(pw, salt, 32).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(h, "hex"), Buffer.from(x, "hex"));
}
export function createUser(email, name, pw) {
  const r = db.prepare("INSERT INTO users(email,name,pass_hash,mcp_token) VALUES(?,?,?,?)")
    .run(email.toLowerCase(), name, hashPw(pw), rid(16));
  return r.lastInsertRowid;
}
export const total = (inv) =>
  JSON.parse(inv.items).reduce((s, i) => s + i.quantity * i.unit_price, 0);
export const today = () => new Date().toISOString().slice(0, 10);
// "overdue" is computed, never stored: sent + past due date
export const effStatus = (inv) =>
  inv.status === "sent" && inv.due_date < today() ? "overdue" : inv.status;
export default db;
