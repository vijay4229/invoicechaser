import express from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import db, { createUser, checkPw, rid } from "./db.js";
import { buildMcp } from "./mcp.js";
import * as S from "./service.js";
import * as V from "./views.js";

const app = express();
app.set("trust proxy", 1);
app.use(express.urlencoded({ extended: false }));
app.use(express.json({ limit: "1mb" }));

// ---------- MCP (remote, stateless Streamable HTTP) ----------
app.post("/mcp/:token", async (req, res) => {
  const user = db.prepare("SELECT * FROM users WHERE mcp_token=?").get(req.params.token);
  if (!user) return res.status(401).json({ error: "Invalid MCP token" });
  const server = buildMcp(user);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
const noSse = (_req, res) => res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed" }, id: null });
app.get("/mcp/:token", noSse);
app.delete("/mcp/:token", noSse);

// ---------- Auth ----------
const cookie = (req) => Object.fromEntries((req.headers.cookie || "").split(";").map((c) => c.trim().split("=")).filter((x) => x[0]));
const auth = (req, res, next) => {
  const s = cookie(req).sid;
  const u = s && db.prepare("SELECT * FROM users WHERE session=?").get(s);
  if (!u) return res.redirect("/login");
  req.user = u; next();
};
const login = (res, id) => {
  const sid = rid(24);
  db.prepare("UPDATE users SET session=? WHERE id=?").run(sid, id);
  res.setHeader("Set-Cookie", `sid=${sid}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
};
app.get("/", (_q, r) => r.redirect("/dashboard"));
app.get("/login", (_q, r) => r.send(V.authPage("login")));
app.get("/signup", (_q, r) => r.send(V.authPage("signup")));
app.post("/login", (req, res) => {
  const u = db.prepare("SELECT * FROM users WHERE email=?").get(String(req.body.email).toLowerCase());
  if (!u || !checkPw(req.body.password, u.pass_hash)) return res.send(V.authPage("login", "Wrong email or password"));
  login(res, u.id); res.redirect("/dashboard");
});
app.post("/signup", (req, res) => {
  try { login(res, createUser(req.body.email, req.body.name, req.body.password)); res.redirect("/settings"); }
  catch { res.send(V.authPage("signup", "That email is already registered")); }
});
app.get("/logout", (_q, res) => { res.setHeader("Set-Cookie", "sid=; Max-Age=0; Path=/"); res.redirect("/login"); });

// ---------- Dashboard ----------
app.get("/dashboard", auth, (req, res) => res.send(V.dashboard(req.user, S.listInvoices(req.user.id))));
app.get("/settings", auth, (req, res) =>
  res.send(V.settingsPage(req.user, `${S.BASE()}/mcp/${req.user.mcp_token}`)));
app.get("/invoice/:id/edit", auth, (req, res) => {
  const inv = S.getInvoice(req.user.id, req.params.id);
  if (!inv) return res.status(404).send("Not found");
  res.send(V.editPage(req.user, inv, db.prepare("SELECT * FROM reminders WHERE invoice_id=? ORDER BY id DESC").all(inv.id)));
});
app.post("/invoice/:id/edit", auth, (req, res) => {
  const b = req.body, items = [];
  for (let k = 0; b[`d${k}`] !== undefined; k++)
    if (b[`d${k}`].trim() && b[`p${k}`] !== "")
      items.push({ description: b[`d${k}`].trim(), quantity: Number(b[`q${k}`]) || 1, unit_price: Number(b[`p${k}`]) });
  if (!items.length) return res.status(400).send("Need at least one item");
  S.updateInvoice(req.user.id, req.params.id, {
    client_name: b.client_name, client_email: b.client_email || null, due_date: b.due_date,
    currency: b.currency || "INR", notes: b.notes, status: b.status, items,
  });
  res.redirect("/dashboard");
});

// ---------- Public invoice (what the client sees) ----------
app.get("/i/:pid", (req, res) => {
  const inv = db.prepare("SELECT * FROM invoices WHERE public_id=?").get(req.params.pid);
  if (!inv) return res.status(404).send("Invoice not found");
  if (!inv.viewed_at) db.prepare("UPDATE invoices SET viewed_at=? WHERE id=?").run(new Date().toISOString(), inv.id);
  res.send(V.publicInvoice(inv, db.prepare("SELECT name FROM users WHERE id=?").get(inv.user_id).name));
});
app.post("/i/:pid/paid", (req, res) => {
  const inv = db.prepare("SELECT * FROM invoices WHERE public_id=?").get(req.params.pid);
  if (inv) S.updateInvoice(inv.user_id, inv.id, { status: "paid" });
  res.redirect(`/i/${req.params.pid}`);
});

// ---------- Scheduler + hosting hooks ----------
app.get("/health", (_q, r) => r.send("ok"));
// External cron (e.g. cron-job.org) can hit this too, in case the host sleeps.
app.get("/cron/:secret", async (req, res) => {
  if (req.params.secret !== process.env.CRON_SECRET) return res.sendStatus(403);
  res.json({ reminders_sent: await S.runAutoReminders() });
});
setInterval(() => S.runAutoReminders().catch(console.error), 60 * 60 * 1000);

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`InvoiceChaser on :${port}`));
