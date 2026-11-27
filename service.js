import db, { rid, total, effStatus, today } from "./db.js";
import { sendEmail } from "./mailer.js";

export const BASE = () => process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
export const publicLink = (inv) => `${BASE()}/i/${inv.public_id}`;
const fmt = (n, c) => `${c} ${n.toLocaleString("en-IN")}`;

export function createInvoice(userId, d) {
  const public_id = rid(6);
  const r = db.prepare(`INSERT INTO invoices(user_id,public_id,client_name,client_email,items,currency,due_date,notes)
    VALUES(?,?,?,?,?,?,?,?)`).run(userId, public_id, d.client_name, d.client_email || null,
    JSON.stringify(d.items), d.currency || "INR", d.due_date, d.notes || null);
  return getInvoice(userId, r.lastInsertRowid);
}
export const getInvoice = (userId, id) =>
  db.prepare("SELECT * FROM invoices WHERE id=? AND user_id=?").get(id, userId);

export function listInvoices(userId, status) {
  const rows = db.prepare("SELECT * FROM invoices WHERE user_id=? ORDER BY id DESC").all(userId);
  return rows.filter((i) => !status || effStatus(i) === status);
}
export function updateInvoice(userId, id, f) {
  const inv = getInvoice(userId, id);
  if (!inv) return null;
  const n = {
    client_name: f.client_name ?? inv.client_name,
    client_email: f.client_email ?? inv.client_email,
    items: f.items ? JSON.stringify(f.items) : inv.items,
    currency: f.currency ?? inv.currency,
    due_date: f.due_date ?? inv.due_date,
    notes: f.notes ?? inv.notes,
    status: f.status ?? inv.status,
  };
  const paid_at = n.status === "paid" ? inv.paid_at || new Date().toISOString() : null;
  db.prepare(`UPDATE invoices SET client_name=?,client_email=?,items=?,currency=?,due_date=?,notes=?,status=?,paid_at=? WHERE id=?`)
    .run(n.client_name, n.client_email, n.items, n.currency, n.due_date, n.notes, n.status, paid_at, id);
  return getInvoice(userId, id);
}
export const view = (inv) => ({
  id: inv.id, client_name: inv.client_name, client_email: inv.client_email,
  items: JSON.parse(inv.items), total: total(inv), currency: inv.currency,
  due_date: inv.due_date, status: effStatus(inv), notes: inv.notes,
  public_link: publicLink(inv), viewed_by_client: !!inv.viewed_at,
  last_reminder_at: inv.last_reminder_at,
});

export function defaultReminder(inv, sender) {
  const t = fmt(total(inv), inv.currency);
  return `Hi ${inv.client_name},\n\nA friendly reminder that invoice #${inv.id} for ${t} was due on ${inv.due_date}.\nYou can view it here: ${publicLink(inv)}\n\nThanks,\n${sender}`;
}
export async function sendReminder(inv, message, source) {
  const user = db.prepare("SELECT name FROM users WHERE id=?").get(inv.user_id);
  const delivered = await sendEmail({
    to: inv.client_email,
    subject: `Payment reminder: invoice #${inv.id}`,
    text: message,
  });
  db.prepare("INSERT INTO reminders(invoice_id,message,source,delivered) VALUES(?,?,?,?)")
    .run(inv.id, message, source, delivered ? 1 : 0);
  db.prepare("UPDATE invoices SET last_reminder_at=? WHERE id=?").run(new Date().toISOString(), inv.id);
  return delivered;
}

// The clock Claude doesn't have: plain cron logic, no AI.
export async function runAutoReminders(everyDays = 3) {
  const rows = db.prepare("SELECT * FROM invoices WHERE status='sent' AND due_date < ?").all(today());
  let n = 0;
  for (const inv of rows) {
    const last = inv.last_reminder_at ? new Date(inv.last_reminder_at).getTime() : 0;
    if (Date.now() - last < everyDays * 864e5) continue;
    const sender = db.prepare("SELECT name FROM users WHERE id=?").get(inv.user_id).name;
    await sendReminder(inv, defaultReminder(inv, sender), "auto");
    n++;
  }
  return n;
}
