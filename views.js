import { total, effStatus } from "./db.js";
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const money = (n, c) => `${esc(c)} ${Number(n).toLocaleString("en-IN")}`;

const css = `
:root{--bg:#f6f7fb;--card:#fff;--tx:#14161f;--mut:#6b7080;--br:#e3e5ee;--ac:#4f46e5}
@media(prefers-color-scheme:dark){:root{--bg:#0f1117;--card:#181b25;--tx:#eceef6;--mut:#9aa0b4;--br:#2a2e3d;--ac:#818cf8}}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,sans-serif;background:var(--bg);color:var(--tx)}
.wrap{max-width:900px;margin:0 auto;padding:24px 16px}nav{display:flex;gap:16px;align-items:center;margin-bottom:24px}
nav b{margin-right:auto;font-size:18px}a{color:var(--ac)}.card{background:var(--card);border:1px solid var(--br);border-radius:12px;padding:20px;margin-bottom:16px}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:10px 8px;border-bottom:1px solid var(--br)}th{color:var(--mut);font-weight:500;font-size:13px}
.wide{overflow-x:auto}input,select,textarea{width:100%;padding:9px;border:1px solid var(--br);border-radius:8px;background:var(--bg);color:var(--tx);font:inherit}
label{display:block;margin:12px 0 4px;color:var(--mut);font-size:13px}button,.btn{background:var(--ac);color:#fff;border:0;padding:9px 16px;border-radius:8px;font:inherit;cursor:pointer;text-decoration:none;display:inline-block}
.btn.sec{background:transparent;color:var(--ac);border:1px solid var(--br)}.tag{padding:2px 10px;border-radius:99px;font-size:12px;font-weight:600}
.paid{background:#16a34a22;color:#16a34a}.overdue{background:#dc262622;color:#dc2626}.sent{background:#2563eb22;color:#2563eb}.draft{background:#88888822;color:var(--mut)}
code{background:var(--bg);padding:2px 6px;border-radius:6px;word-break:break-all}.row{display:grid;grid-template-columns:3fr 1fr 1fr;gap:8px}.mut{color:var(--mut)}`;

export const page = (title, body, user) => `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${css}</style></head>
<body><div class="wrap">${user ? `<nav><b>InvoiceChaser</b><a href="/dashboard">Invoices</a><a href="/settings">Connect Claude</a><a href="/logout">Logout</a></nav>` : ""}${body}</div></body></html>`;

export const tag = (s) => `<span class="tag ${s}">${s}</span>`;

export function dashboard(user, invs) {
  const rows = invs.map((i) => `<tr><td>#${i.id}</td><td>${esc(i.client_name)}</td><td>${money(total(i), i.currency)}</td>
  <td>${esc(i.due_date)}</td><td>${tag(effStatus(i))}</td><td><a href="/invoice/${i.id}/edit">Edit</a> · <a href="/i/${i.public_id}" target="_blank">Client view</a></td></tr>`).join("");
  const out = invs.filter((i) => effStatus(i) !== "paid" && effStatus(i) !== "draft").reduce((s, i) => s + total(i), 0);
  return page("Invoices", `<div class="card"><h2 style="margin-top:0">Hi ${esc(user.name)}</h2>
  <p class="mut">Outstanding: <b style="color:var(--tx)">${out.toLocaleString("en-IN")}</b>. Create invoices by asking Claude, then edit them here.</p></div>
  <div class="card wide"><table><tr><th>#</th><th>Client</th><th>Total</th><th>Due</th><th>Status</th><th></th></tr>
  ${rows || `<tr><td colspan="6" class="mut">No invoices yet. Connect Claude and ask it to create one.</td></tr>`}</table></div>`, user);
}

export function editPage(user, inv, reminders) {
  const items = JSON.parse(inv.items);
  const rows = items.map((it, k) => `<div class="row"><input name="d${k}" value="${esc(it.description)}"><input name="q${k}" type="number" step="any" value="${it.quantity}"><input name="p${k}" type="number" step="any" value="${it.unit_price}"></div>`).join("");
  const spare = [items.length, items.length + 1].map((k) => `<div class="row"><input name="d${k}" placeholder="New item"><input name="q${k}" type="number" step="any" placeholder="Qty"><input name="p${k}" type="number" step="any" placeholder="Price"></div>`).join("");
  const rem = reminders.map((r) => `<tr><td>${esc(r.sent_at)}</td><td>${esc(r.source)}</td><td>${r.delivered ? "emailed" : "logged"}</td></tr>`).join("");
  return page(`Invoice #${inv.id}`, `<div class="card"><h2 style="margin-top:0">Invoice #${inv.id} ${tag(effStatus(inv))}</h2>
  <p>Client link: <code>${esc(inv.public_id)}</code> <a href="/i/${inv.public_id}" target="_blank">open</a></p>
  <form method="post" action="/invoice/${inv.id}/edit">
  <label>Client name</label><input name="client_name" value="${esc(inv.client_name)}" required>
  <label>Client email</label><input name="client_email" type="email" value="${esc(inv.client_email)}">
  <label>Due date</label><input name="due_date" type="date" value="${esc(inv.due_date)}" required>
  <label>Currency</label><input name="currency" value="${esc(inv.currency)}">
  <label>Line items (description / qty / unit price)</label>${rows}${spare}
  <label>Notes</label><textarea name="notes" rows="3">${esc(inv.notes)}</textarea>
  <label>Status</label><select name="status">${["draft", "sent", "paid"].map((s) => `<option ${inv.status === s ? "selected" : ""}>${s}</option>`).join("")}</select>
  <p><button>Save changes</button> <a class="btn sec" href="/dashboard">Back</a></p></form></div>
  <div class="card"><h3 style="margin-top:0">Reminder history</h3><table><tr><th>When</th><th>By</th><th>Delivery</th></tr>${rem || `<tr><td colspan="3" class="mut">None yet</td></tr>`}</table></div>`, user);
}

export function publicInvoice(inv, sender) {
  const items = JSON.parse(inv.items);
  const rows = items.map((i) => `<tr><td>${esc(i.description)}</td><td>${i.quantity}</td><td>${money(i.unit_price, inv.currency)}</td><td>${money(i.quantity * i.unit_price, inv.currency)}</td></tr>`).join("");
  const st = effStatus(inv);
  return page(`Invoice #${inv.id}`, `<div class="card"><h2 style="margin-top:0">Invoice #${inv.id} ${tag(st)}</h2>
  <p>From <b>${esc(sender)}</b><br>To <b>${esc(inv.client_name)}</b><br>Due <b>${esc(inv.due_date)}</b></p>
  <div class="wide"><table><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr>${rows}
  <tr><td colspan="3" style="text-align:right"><b>Total</b></td><td><b>${money(total(inv), inv.currency)}</b></td></tr></table></div>
  ${inv.notes ? `<p class="mut">${esc(inv.notes)}</p>` : ""}
  ${st === "paid" ? `<p>✓ Paid. Thank you!</p>` : `<form method="post" action="/i/${inv.public_id}/paid"><button>I've paid this invoice</button></form><p class="mut">Tapping this notifies ${esc(sender)} to confirm your payment.</p>`}</div>`);
}

export function settingsPage(user, url) {
  return page("Connect Claude", `<div class="card"><h2 style="margin-top:0">Connect to Claude</h2>
  <p>Your private MCP URL (treat it like a password):</p><p><code>${esc(url)}</code></p>
  <ol><li>Open Claude → <b>Settings → Connectors</b></li><li>Click <b>Add custom connector</b></li>
  <li>Name: <code>InvoiceChaser</code>, URL: paste the link above, then save</li>
  <li>In a chat, enable the connector and try: <i>"Invoice Acme Corp (billing@acme.com) ₹85,000 for the logo project, due in 15 days."</i></li></ol>
  <p class="mut">Then: <i>"Which invoices are overdue? Write a firm but polite reminder to each and send it."</i></p></div>`, user);
}

export const authPage = (mode, error) => page(mode === "login" ? "Login" : "Sign up", `<div class="card" style="max-width:380px;margin:40px auto">
  <h2 style="margin-top:0">InvoiceChaser</h2><p class="mut">Invoices Claude creates. Reminders Claude can't forget.</p>
  ${error ? `<p style="color:#dc2626">${esc(error)}</p>` : ""}
  <form method="post" action="/${mode}">${mode === "signup" ? `<label>Name</label><input name="name" required>` : ""}
  <label>Email</label><input name="email" type="email" required><label>Password</label><input name="password" type="password" minlength="6" required>
  <p><button>${mode === "login" ? "Log in" : "Create account"}</button></p></form>
  <p class="mut">${mode === "login" ? `New? <a href="/signup">Sign up</a>` : `Have an account? <a href="/login">Log in</a>`}</p></div>`);
