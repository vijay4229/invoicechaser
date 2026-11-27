# InvoiceChaser
Claude creates invoices and writes reminders. This app stores them, lets humans edit, hosts the client's invoice page, and sends reminders on a schedule. **No AI inside**: no AI SDKs or keys anywhere.

## Connect to Claude
1. Log in at the app URL (test account: demo@invoicechaser.app / demo1234)
2. Open **Connect Claude** and copy your MCP URL (`/mcp/<token>`)
3. Claude -> Settings -> Connectors -> Add custom connector -> paste URL -> save
4. In a chat, enable the connector and try: "Invoice Acme (billing@acme.com) INR 85,000 for the logo project, due in 15 days."

## Tools
create_invoice, list_invoices, update_invoice, get_overdue_invoices, send_reminder

## Run locally
npm install && npm run seed && npm start
