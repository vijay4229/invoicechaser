import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import * as S from "./service.js";
import db, { effStatus } from "./db.js";

const item = z.object({
  description: z.string(),
  quantity: z.number().positive().default(1),
  unit_price: z.number().nonnegative(),
});
const ok = (obj) => ({ content: [{ type: "text", text: JSON.stringify(obj, null, 2) }] });
const err = (m) => ({ isError: true, content: [{ type: "text", text: m }] });

export function buildMcp(user) {
  const s = new McpServer({ name: "invoicechaser", version: "1.0.0" });

  s.registerTool("create_invoice", {
    description: "Create an invoice and get a public link the client can open. Today's date is needed to compute due_date (YYYY-MM-DD).",
    inputSchema: {
      client_name: z.string(), client_email: z.string().email().optional(),
      items: z.array(item).min(1), due_date: z.string().describe("YYYY-MM-DD"),
      currency: z.string().default("INR"), notes: z.string().optional(),
    },
  }, async (a) => ok(S.view(S.createInvoice(user.id, a))));

  s.registerTool("list_invoices", {
    description: "List the user's invoices. Optionally filter by status: sent, paid, overdue, draft.",
    inputSchema: { status: z.enum(["sent", "paid", "overdue", "draft"]).optional() },
  }, async ({ status }) => ok(S.listInvoices(user.id, status).map(S.view)));

  s.registerTool("update_invoice", {
    description: "Edit an invoice. Pass only fields to change. Set status to 'paid' to mark paid. If you pass items it replaces all items.",
    inputSchema: {
      id: z.number(), client_name: z.string().optional(), client_email: z.string().email().optional(),
      items: z.array(item).optional(), due_date: z.string().optional(), currency: z.string().optional(),
      notes: z.string().optional(), status: z.enum(["draft", "sent", "paid"]).optional(),
    },
  }, async ({ id, ...f }) => {
    const r = S.updateInvoice(user.id, id, f);
    return r ? ok(S.view(r)) : err("Invoice not found");
  });

  s.registerTool("get_overdue_invoices", {
    description: "Get unpaid invoices past their due date, with days overdue and reminder history, so you can write tailored follow-ups.",
    inputSchema: {},
  }, async () => ok(S.listInvoices(user.id, "overdue").map((i) => ({
    ...S.view(i),
    days_overdue: Math.floor((Date.now() - new Date(i.due_date)) / 864e5),
    reminders_sent: db.prepare("SELECT COUNT(*) c FROM reminders WHERE invoice_id=?").get(i.id).c,
  }))));

  s.registerTool("send_reminder", {
    description: "Email a reminder to the client. YOU write the message (plain text, include the public link). The app only delivers it.",
    inputSchema: { id: z.number(), message: z.string().min(10) },
  }, async ({ id, message }) => {
    const inv = S.getInvoice(user.id, id);
    if (!inv) return err("Invoice not found");
    if (!inv.client_email) return err("This invoice has no client_email. Use update_invoice to add one.");
    if (effStatus(inv) === "paid") return err("Invoice is already paid");
    const delivered = await S.sendReminder(inv, message, "claude");
    return ok({ sent: true, delivered, to: inv.client_email });
  });

  return s;
}
