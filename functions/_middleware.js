function isSiteHidden(rawValue) {
  if (!rawValue || typeof rawValue !== "string") return false;
  const trimmed = rawValue.trim().toLowerCase();
  if (trimmed === "hidden" || trimmed === "true") return true;
  return /^\s*status\s*=\s*hidden\b/im.test(rawValue);
}

const GHOSTLY_OFFLINE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>&#8203;</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{
    width:100%;height:100%;overflow:hidden;background:#000;
    display:flex;align-items:center;justify-content:center;
  }
  .scene{
    position:relative;width:100vw;height:100vh;
    display:flex;align-items:center;justify-content:center;
    background:radial-gradient(circle at 50% 50%, #050811 0%, #000 68%);
  }
  .mist{
    position:absolute;width:62vmax;height:62vmax;border-radius:50%;
    filter:blur(75px);opacity:0.22;pointer-events:none;
    background:radial-gradient(circle, rgba(148,163,184,0.35) 0%, rgba(56,189,248,0.12) 45%, transparent 72%);
    animation:drift 11s ease-in-out infinite alternate;
  }
  .mist.two{
    width:46vmax;height:46vmax;opacity:0.16;
    background:radial-gradient(circle, rgba(226,232,240,0.28) 0%, rgba(100,116,139,0.1) 50%, transparent 72%);
    animation:driftTwo 15s ease-in-out infinite alternate;
  }
  .specter{
    position:relative;width:120px;height:120px;
    display:flex;align-items:center;justify-content:center;
    animation:floatGhost 5.5s ease-in-out infinite;
  }
  .aura{
    position:absolute;inset:-18px;border-radius:50%;
    border:1px solid rgba(255,255,255,0.08);
    box-shadow:0 0 45px rgba(148,163,184,0.18), inset 0 0 28px rgba(255,255,255,0.06);
    animation:pulseAura 4.5s ease-in-out infinite;
  }
  .aura.outer{
    inset:-42px;border-color:rgba(255,255,255,0.04);
    animation-delay:-2.2s;
  }
  svg{
    width:72px;height:72px;opacity:0.78;
    filter:drop-shadow(0 0 22px rgba(226,232,240,0.35));
  }
  @keyframes drift{
    0%{transform:translate(-6%,-4%) scale(0.95)}
    100%{transform:translate(6%,5%) scale(1.08)}
  }
  @keyframes driftTwo{
    0%{transform:translate(7%,4%) scale(1.05)}
    100%{transform:translate(-7%,-5%) scale(0.92)}
  }
  @keyframes floatGhost{
    0%,100%{transform:translateY(0px);opacity:0.72}
    50%{transform:translateY(-10px);opacity:0.96}
  }
  @keyframes pulseAura{
    0%,100%{transform:scale(0.94);opacity:0.35}
    50%{transform:scale(1.08);opacity:0.85}
  }
</style>
</head>
<body>
  <div class="scene">
    <div class="mist"></div>
    <div class="mist two"></div>
    <div class="specter">
      <div class="aura outer"></div>
      <div class="aura"></div>
      <svg viewBox="0 0 64 64" fill="none">
        <defs>
          <linearGradient id="g" x1="32" y1="6" x2="32" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#f8fafc" stop-opacity="0.92"/>
            <stop offset="65%" stop-color="#94a3b8" stop-opacity="0.45"/>
            <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <path d="M32 8C20.95 8 12 16.95 12 28v24c0 1.8 2.1 2.7 3.4 1.5l4.4-4.1c1.2-1.1 3-1.1 4.2 0l3.9 3.6c1.2 1.1 3 1.1 4.2 0l3.9-3.6c1.2-1.1 3-1.1 4.2 0l4.4 4.1c1.3 1.2 3.4.3 3.4-1.5V28C52 16.95 43.05 8 32 8Z" fill="url(#g)"/>
        <circle cx="25" cy="27" r="2.6" fill="#020617" opacity="0.88"/>
        <circle cx="39" cy="27" r="2.6" fill="#020617" opacity="0.88"/>
      </svg>
    </div>
  </div>
</body>
</html>`;

export async function onRequest(context) {
  if (isSiteHidden(context.env.HIDE_THE_SITE)) {
    return new Response(GHOSTLY_OFFLINE_HTML, {
      status: 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  return context.next();
}
