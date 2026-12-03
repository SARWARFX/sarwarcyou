function isSiteHidden(rawValue) {
  if (!rawValue || typeof rawValue !== "string") return false;
  const trimmed = rawValue.trim().toLowerCase();
  if (trimmed === "hidden" || trimmed === "true") return true;
  return /^\s*status\s*=\s*hidden\b/im.test(rawValue);
}

export async function onRequest(context) {
  if (isSiteHidden(context.env.HIDE_THE_SITE)) {
    return new Response(
      `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title><style>html,body{margin:0;height:100%;background:#000;color:#64748b;display:flex;align-items:center;justify-content:center;font-family:monospace;letter-spacing:.18em;text-transform:uppercase;font-size:13px;}</style></head><body>Site Temporarily Offline</body></html>`,
      {
        status: 503,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      }
    );
  }

  return context.next();
}
