import db, { createUser } from "./db.js";
import { createInvoice, updateInvoice } from "./service.js";
const d = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
let u = db.prepare("SELECT * FROM users WHERE email='demo@invoicechaser.app'").get();
if (!u) { const id = createUser("demo@invoicechaser.app", "Demo Freelancer", "demo1234"); u = db.prepare("SELECT * FROM users WHERE id=?").get(id);
  createInvoice(u.id, { client_name: "Acme Corp", client_email: "billing@acme.example", items: [{ description: "Logo design", quantity: 1, unit_price: 85000 }], due_date: d(-9), notes: "Thanks for your business!" });
  const p = createInvoice(u.id, { client_name: "Globex", client_email: "ap@globex.example", items: [{ description: "Website audit", quantity: 1, unit_price: 40000 }], due_date: d(-20) });
  updateInvoice(u.id, p.id, { status: "paid" });
  createInvoice(u.id, { client_name: "Initech", client_email: "pay@initech.example", items: [{ description: "Brand guidelines", quantity: 2, unit_price: 25000 }], due_date: d(10) });
}
console.log("Demo user: demo@invoicechaser.app / demo1234\nMCP token:", u.mcp_token);
