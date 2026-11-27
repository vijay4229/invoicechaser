// Plain transactional email (NOT AI). Uses Resend's REST API if a key is set,
// otherwise just logs so the demo works with zero setup.
export async function sendEmail({ to, subject, text }) {
  const key = process.env.RESEND_API_KEY;
  if (!key || !to) { console.log(`[email:log-only] to=${to} subject=${subject}\n${text}\n`); return false; }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.MAIL_FROM || "InvoiceChaser <onboarding@resend.dev>", to, subject, text }),
  });
  if (!res.ok) console.error("email failed", res.status, await res.text());
  return res.ok;
}
