const REPO_ID = "SARWARFX/stream-directory";

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }

  const url = new URL(request.url);
  const cleanPath = decodeURIComponent(url.pathname).replace(/^\/media\/+/i, "");
  if (!cleanPath) {
    return new Response("Missing path", { status: 400 });
  }

  const hfFileUrl = `https://huggingface.co/datasets/${REPO_ID}/resolve/main/${encodeURI(cleanPath)}`;
  const forwardHeaders = new Headers();
  const range = request.headers.get("Range");
  if (range) forwardHeaders.set("Range", range);
  if (env.HF_TOKEN) forwardHeaders.set("Authorization", `Bearer ${env.HF_TOKEN}`);

  const hfRes = await fetch(hfFileUrl, {
    method: request.method,
    headers: forwardHeaders,
    redirect: "follow",
    cf: {
      cacheEverything: true,
      cacheTtl: 31536000,
    },
  });

  const responseHeaders = new Headers(hfRes.headers);
  responseHeaders.set("Access-Control-Allow-Origin", "*");
  responseHeaders.set("Accept-Ranges", "bytes");
  responseHeaders.set("Cache-Control", "public, max-age=31536000, immutable");

  return new Response(hfRes.body, {
    status: hfRes.status,
    statusText: hfRes.statusText,
    headers: responseHeaders,
  });
}
