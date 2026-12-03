const REPO_ID = "SARWARFX/stream-directory";

const WALLPAPER_PATH = "Photographs/Favorite/webmedia-serial-33.jpg";

const SLIDESHOW_PATHS = [
  "Photographs/Favorite/webmedia-serial-36.jpg",
  "Photographs/Favorite/webmedia-serial-31.jpg",
  "Photographs/Favorite/Akhi1.jpeg",
  "Photographs/2027/file- 24.jpg",
  "Photographs/2027/file- 18.jpg",
  "Photographs/2027/Kriti2.jpg",
  "Photographs/2027/kar.jpg",
  "Photographs/2027/jacq (9).jpg",
  "Photographs/2027/jacq (1).jpg",
  "Photographs/2027/TSMOU (2).jpg",
  "Photographs/2027/TSMOU (1).jpg",
  "Photographs/2026/webmedia-serial-243.jpg",
  "Photographs/2026/webmedia-serial-242.jpeg",
  "Photographs/2026/webmedia-serial-215.png",
  "Photographs/2026/webmedia-serial-205.jpg",
  "Photographs/2026/webmedia-serial-200.jpg",
  "Photographs/2026/webmedia-serial-189.jpg",
  "Photographs/2026/webmedia-serial-188.jpg",
  "Photographs/2026/webmedia-serial-179.jpg",
  "Photographs/2025/images.webp",
  "Photographs/2026/article.jpg",
  "Photographs/2025/webmedia-serial-162.jpeg",
  "Photographs/2025/webmedia-serial-160.jpeg",
  "Photographs/2025/webmedia-serial-152.webp",
  "Photographs/2025/webmedia-serial-134.jpg",
  "Photographs/2025/webmedia-serial-119.jpg",
  "Photographs/2025/webmedia-serial-88.jpg",
  "Photographs/2025/webmedia-serial-83.jpeg",
  "Photographs/2025/webmedia-serial-78.jpeg",
  "Photographs/Older/Capturey.PNG",
];

const VIDEO_PATHS = [
  "Video Clips/Favorite/webmedia-serial-496.mp4",
  "Video Clips/Favorite/webmedia-serial-476.mp4",
  "Video Clips/Favorite/webmedia-serial-467.mp4",
  "Video Clips/Favorite/webmedia-serial-462.mp4",
  "Video Clips/Favorite/webmedia-serial-458.mp4",
  "Video Clips/Favorite/webmedia-serial-463.mp4",
  "Video Clips/Favorite/webmedia-serial-450.mp4",
  "Video Clips/Favorite/webmedia-serial-449.mp4",
  "Video Clips/Favorite/webmedia-serial-445.mp4",
  "Video Clips/Favorite/webmedia-serial-443.mp4",
  "Video Clips/Favorite/webmedia-serial-442.mp4",
  "Video Clips/Favorite/webmedia-serial-437.mp4",
  "Video Clips/Favorite/Neela Mami4.mp4",
  "Video Clips/Favorite/Konika anty.mp4",
  "Video Clips/Favorite/beauty& Sarwar 2.mp4",
  "Video Clips/Favorite/batch_progress_converter2.mp4",
  "Video Clips/2027/Sarwar&Tanzila.mp4",
  "Video Clips/2027/webmedia-serial-426.mp4",
  "Video Clips/2025/file- 10.mp4",
  "Video Clips/Older/Clip (23).mp4",
  "Video Clips/Older/Clip (19).mp4",
  "Video Clips/Older/webmedia-serial-357.mp4",
  "Video Clips/Older/satals.mp4",
  "Video Clips/Older/webmedia-serial-359.mp4",
];

function isSiteHidden(rawValue) {
  if (!rawValue || typeof rawValue !== "string") return false;
  const trimmed = rawValue.trim().toLowerCase();
  if (trimmed === "hidden" || trimmed === "true") return true;
  return /^\s*status\s*=\s*hidden\b/im.test(rawValue);
}

async function proxyHiddenAsset(request, env, assetPath) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }

  const encodedPath = assetPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  const hfUrl = `https://huggingface.co/datasets/${REPO_ID}/resolve/main/${encodedPath}`;

  const forwardHeaders = new Headers();
  const range = request.headers.get("Range");
  if (range) forwardHeaders.set("Range", range);
  if (env.HF_TOKEN) forwardHeaders.set("Authorization", `Bearer ${env.HF_TOKEN}`);

  const hfRes = await fetch(hfUrl, {
    method: request.method,
    headers: forwardHeaders,
    redirect: "follow",
    cf: {
      cacheEverything: true,
      cacheTtl: 31536000,
    },
  });

  const headers = new Headers(hfRes.headers);
  for (const key of [...headers.keys()]) {
    const lower = key.toLowerCase();
    if (
      lower.startsWith("x-hf-") ||
      lower.startsWith("x-linked-") ||
      lower === "x-repo-commit" ||
      lower === "x-xet-hash" ||
      lower === "x-request-id" ||
      lower === "set-cookie"
    ) {
      headers.delete(key);
    }
  }
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", "public, max-age=86400");

  return new Response(hfRes.body, {
    status: hfRes.status,
    statusText: hfRes.statusText,
    headers,
  });
}

function resolveHiddenAssetPath(pathname) {
  if (pathname === "/_v/w") return WALLPAPER_PATH;

  const photoMatch = /^\/_v\/p\/(\d+)$/.exec(pathname);
  if (photoMatch) {
    const idx = Number(photoMatch[1]);
    if (Number.isInteger(idx) && idx >= 0 && idx < SLIDESHOW_PATHS.length) {
      return SLIDESHOW_PATHS[idx];
    }
  }

  const clipMatch = /^\/_v\/c\/(\d+)$/.exec(pathname);
  if (clipMatch) {
    const idx = Number(clipMatch[1]);
    if (Number.isInteger(idx) && idx >= 0 && idx < VIDEO_PATHS.length) {
      return VIDEO_PATHS[idx];
    }
  }

  return null;
}

function buildOfflineHtml(videoIndex) {
  const slidesHtml = [0, 1]
    .flatMap(() =>
      SLIDESHOW_PATHS.map(
        (_, i) => `<img src="/_v/p/${i}" alt="" loading="eager" decoding="async" draggable="false">`
      )
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>&#8203;</title>
<style>
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
  html,body{
    width:100%;height:100%;height:100dvh;overflow:hidden;
    background:#050608;user-select:none;-webkit-user-select:none;
  }
  .marquee{
    position:fixed;inset:0;z-index:1;display:flex;align-items:center;
    overflow:hidden;pointer-events:none;
  }
  .marquee::after{
    content:"";position:fixed;inset:0;pointer-events:none;
    background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,0.18) 0%,rgba(0,0,0,0.62) 100%);
  }
  .track{
    display:flex;align-items:center;gap:0;width:max-content;
    will-change:transform;animation:slideRTL 160s linear infinite;
  }
  .track img{
    height:100dvh;width:auto;max-width:none;object-fit:cover;
    border-radius:0;box-shadow:none;display:block;
    opacity:0.42;filter:saturate(0.95) contrast(1.04);pointer-events:none;
  }
  @keyframes slideRTL{
    0%{transform:translate3d(0,0,0)}
    100%{transform:translate3d(-50%,0,0)}
  }
  .stage{
    position:relative;z-index:2;width:100vw;height:100vh;height:100dvh;
    padding:3vh 2.5vw;display:grid;grid-template-columns:1fr 1fr;
    align-items:center;justify-items:center;gap:2vw;overflow:hidden;
  }
  .pane{
    position:relative;width:100%;height:100%;
    display:flex;align-items:center;justify-content:center;
    overflow:hidden;pointer-events:none;
  }
  .pane-image img{
    width:auto;height:auto;max-width:calc(100% - 32px);max-height:88dvh;
    object-fit:contain;display:block;border:none;outline:none;
    border-radius:12px;box-shadow:none;
    pointer-events:none;animation:swayLR 11s ease-in-out infinite alternate;
    will-change:transform;
  }
  @keyframes swayLR{
    0%{transform:translateX(-16px)}
    100%{transform:translateX(16px)}
  }
  .pane-video video{
    width:auto;height:auto;max-width:100%;max-height:88dvh;
    object-fit:contain;display:block;border:none;outline:none;
    border-radius:12px;box-shadow:none;
    pointer-events:none;
  }
  .pane-video::after{
    content:"";position:absolute;inset:0;z-index:5;
    background:transparent;pointer-events:auto;
  }
  video::-webkit-media-controls,
  video::-webkit-media-controls-enclosure,
  video::-webkit-media-controls-panel,
  video::-webkit-media-controls-overlay-play-button,
  video::-webkit-media-controls-start-playback-button{
    display:none!important;opacity:0!important;-webkit-appearance:none!important;
  }
  @media (orientation:portrait),(max-width:768px){
    .stage{grid-template-columns:1fr;padding:4dvh 4vw}
    .pane-video{display:none}
    .pane-image img{max-height:86dvh;max-width:calc(92vw - 24px)}
  }
</style>
</head>
<body>
  <div class="marquee" aria-hidden="true">
    <div class="track">${slidesHtml}</div>
  </div>
  <main class="stage">
    <section class="pane pane-image">
      <img src="/_v/w" alt="" draggable="false">
    </section>
    <section class="pane pane-video">
      <video id="v" src="/_v/c/${videoIndex}" autoplay muted loop playsinline disablepictureinpicture disableremoteplayback tabindex="-1" aria-hidden="true" controlslist="nodownload nofullscreen noremoteplayback"></video>
    </section>
  </main>
  <script>
    (function(){
      var v=document.getElementById("v");
      if(!v)return;
      v.muted=true;v.defaultMuted=true;v.controls=false;
      var p=v.play();if(p&&p.catch)p.catch(function(){});
    })();
  </script>
</body>
</html>`;
}

async function checkSiteHidden(env) {
  if (env.SITE_KV) {
    try {
      const kvValue = await env.SITE_KV.get("HIDE_THE_SITE");
      if (kvValue !== null && kvValue !== "") {
        return isSiteHidden(kvValue);
      }
    } catch (_) {
      // Fall back to environment variable if KV read fails
    }
  }
  return isSiteHidden(env.HIDE_THE_SITE);
}

export async function onRequest(context) {
  if (await checkSiteHidden(context.env)) {
    const url = new URL(context.request.url);
    const assetPath = resolveHiddenAssetPath(url.pathname);
    if (assetPath) {
      return proxyHiddenAsset(context.request, context.env, assetPath);
    }

    const chosenIndex = Math.floor(Math.random() * VIDEO_PATHS.length);
    return new Response(buildOfflineHtml(chosenIndex), {
      status: 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  return context.next();
}
