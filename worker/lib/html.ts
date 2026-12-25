function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderStatusPage(opts: {
  title: string;
  heading: string;
  message: string;
  badge: string;
}): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(opts.title)}</title>
    <style>
      :root { color-scheme: light; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #f8fafc;
        color: #0f172a;
      }
      .card {
        width: 100%;
        max-width: 440px;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        padding: 32px;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
        text-align: center;
      }
      .badge {
        display: inline-block;
        padding: 4px 12px;
        border-radius: 9999px;
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 0.03em;
        text-transform: uppercase;
        background: #f1f5f9;
        color: #475569;
        margin-bottom: 16px;
      }
      h1 {
        margin: 0 0 10px;
        font-size: 22px;
        font-weight: 700;
        letter-spacing: -0.02em;
      }
      p {
        margin: 0 0 24px;
        font-size: 15px;
        line-height: 1.55;
        color: #475569;
      }
      a {
        display: inline-block;
        padding: 10px 18px;
        border-radius: 10px;
        background: #0f172a;
        color: #ffffff;
        font-size: 14px;
        font-weight: 500;
        text-decoration: none;
      }
      a:hover { background: #1e293b; }
    </style>
  </head>
  <body>
    <main class="card">
      <div class="badge">${escapeHtml(opts.badge)}</div>
      <h1>${escapeHtml(opts.heading)}</h1>
      <p>${escapeHtml(opts.message)}</p>
      <a href="/">Open QR Proxy</a>
    </main>
  </body>
</html>`;
}
