/**
 * Email delivery via Resend.
 * Requires RESEND_API_KEY in Railway Variables.
 * If the key is absent, functions log a warning and return silently.
 */

const FROM = 'Stablecoin Intelligence Alerts <alerts@example.com>';
const BASE_URL = 'https://api.resend.com';

async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn('[Email] RESEND_API_KEY not set — skipping email to', to);
    return;
  }
  const res = await fetch(`${BASE_URL}/emails`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: FROM, to, subject, html }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    console.warn(`[Email] Resend error ${res.status}:`, text);
  }
}

export async function sendDepegAlert(
  email: string,
  ticker: string,
  deviationBps: number,
): Promise<void> {
  // Strip non-alphanumeric chars to prevent SMTP header injection
  const safeTicker = ticker.replace(/[^\w-]/g, '').slice(0, 20);
  const pct = (deviationBps / 100).toFixed(2);
  const subject = `⚠️ Stablecoin Intelligence Alert: ${safeTicker} peg deviation ${pct}%`;
  const html = `
<div style="font-family:monospace;max-width:600px;margin:0 auto;padding:24px;">
  <div style="border-left:4px solid #ef4444;padding-left:16px;margin-bottom:24px;">
    <h2 style="margin:0 0 8px;font-size:20px;">Peg deviation alert</h2>
    <p style="margin:0;color:#6b7280;font-size:14px;">Your Stablecoin Intelligence monitor triggered</p>
  </div>
  <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
    <tr>
      <td style="padding:12px;border:1px solid #e5e7eb;font-weight:bold;background:#f9fafb;">Asset</td>
      <td style="padding:12px;border:1px solid #e5e7eb;">${safeTicker}</td>
    </tr>
    <tr>
      <td style="padding:12px;border:1px solid #e5e7eb;font-weight:bold;background:#f9fafb;">Deviation</td>
      <td style="padding:12px;border:1px solid #e5e7eb;color:#ef4444;font-weight:bold;">${pct}% from $1 peg</td>
    </tr>
    <tr>
      <td style="padding:12px;border:1px solid #e5e7eb;font-weight:bold;background:#f9fafb;">Threshold</td>
      <td style="padding:12px;border:1px solid #e5e7eb;">${deviationBps} bps</td>
    </tr>
  </table>
  <p style="margin-bottom:16px;">
    <a href="https://example.com/stablecoins/${safeTicker.toLowerCase()}"
       style="background:#00D26A;color:#fff;padding:10px 20px;text-decoration:none;font-weight:bold;display:inline-block;">
      View ${safeTicker} on Stablecoin Intelligence →
    </a>
  </p>
  <p style="color:#9ca3af;font-size:12px;margin-top:24px;">
    You set this alert on Stablecoin Intelligence. To remove it, visit the coin page and click the bell icon.<br/>
    Stablecoin Intelligence — Stablecoin Intelligence Platform · <a href="https://example.com">example.com</a>
  </p>
</div>`;
  await sendEmail(email, subject, html);
}

export async function sendNewsletterWelcome(email: string, name?: string): Promise<void> {
  const subject = 'Welcome to Stablecoin Intelligence — Stablecoin Intelligence';
  const html = `
<div style="font-family:monospace;max-width:600px;margin:0 auto;padding:24px;">
  <h2>Welcome to Stablecoin Intelligence${name ? ', ' + name : ''}.</h2>
  <p>You're now subscribed to stablecoin market intelligence from Stablecoin Intelligence.</p>
  <p>
    <a href="https://example.com/market" style="color:#00D26A;">→ Market Intelligence</a><br/>
    <a href="https://example.com/flow" style="color:#00D26A;">→ Issuance Flow</a><br/>
    <a href="https://example.com/stablecoins" style="color:#00D26A;">→ Full Directory</a>
  </p>
  <p style="color:#9ca3af;font-size:12px;margin-top:24px;">
    Stablecoin Intelligence · <a href="https://example.com">example.com</a>
  </p>
</div>`;
  await sendEmail(email, subject, html);
}
