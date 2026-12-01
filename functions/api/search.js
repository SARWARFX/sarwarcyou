const DEFAULT_SERPAPI_KEY = "1e6dfde66c70ad13ffc6ab2c6de4f44daf9c81dfb5d3ae381fe5cfc14b3cbb9d";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept",
  "Access-Control-Max-Age": "86400",
};

const CACHE_TTL_SECONDS = 30 * 24 * 60 * 60;
const CACHE_VERSION = "serpapi_v3_30d";

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const rawQuery = (url.searchParams.get("q") || "").trim();
  if (!rawQuery) {
    return new Response(
      JSON.stringify({ status: "ok", query: "", count: 0, results: [] }),
      { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
    );
  }

  const cleanQuery = rawQuery.replace(/[\r\n\t]/g, " ").slice(0, 150);
  const cacheKey = new Request(
    `https://cache.streaming-site.local/search/${CACHE_VERSION}/${encodeURIComponent(cleanQuery.toLowerCase())}`,
    { method: "GET" }
  );
  const cache = caches.default;

  const cachedResponse = await cache.match(cacheKey);
  if (cachedResponse) {
    const cloned = new Response(cachedResponse.body, cachedResponse);
    cloned.headers.set("X-Cache", "HIT");
    cloned.headers.set("Access-Control-Allow-Origin", "*");
    return cloned;
  }

  let results = [];
  const apiKey = env.SERPAPI_KEY || DEFAULT_SERPAPI_KEY;

  try {
    const serpUrl =
      `https://serpapi.com/search.json?engine=google_images&q=${encodeURIComponent(cleanQuery)}&ijn=0&api_key=${apiKey}`;

    const serpResp = await fetch(serpUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "application/json",
      },
    });

    if (serpResp.ok) {
      const serpData = await serpResp.json();
      const images = Array.isArray(serpData?.images_results) ? serpData.images_results : [];

      results = images
        .filter((img) => img && (img.original || img.thumbnail))
        .map((img) => {
          const originalUrl = (img.original || img.thumbnail || "").replace(/^http:\/\//i, "https://");
          const thumbUrl = (img.thumbnail || img.original || "").replace(/^http:\/\//i, "https://");
          return {
            title: "",
            image: originalUrl,
            thumbnail: thumbUrl,
            source: originalUrl,
            width: img.original_width || 1200,
            height: img.original_height || 800,
          };
        });
    }

    if (results.length === 0) {
      const wikiUrl =
        `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
          cleanQuery
        )}&gsrnamespace=6&gsrlimit=50&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=800&format=json&origin=*`;

      const wikiResp = await fetch(wikiUrl, {
        headers: { "User-Agent": "StreamingSite-Search/3.0" },
      });

      if (wikiResp.ok) {
        const wikiData = await wikiResp.json();
        const pages = wikiData?.query?.pages ? Object.values(wikiData.query.pages) : [];
        results = pages
          .filter((p) => {
            const info = p.imageinfo?.[0];
            return info && info.mime?.startsWith("image/") && !info.url.endsWith(".svg");
          })
          .map((p) => {
            const info = p.imageinfo[0];
            const imgUrl = (info.url || "").replace(/^http:\/\//i, "https://");
            const thumbUrl = (info.thumburl || imgUrl).replace(/^http:\/\//i, "https://");
            return {
              title: "",
              image: imgUrl,
              thumbnail: thumbUrl,
              source: imgUrl,
              width: info.width || 1200,
              height: info.height || 800,
            };
          });
      }
    }

    const finalResponse = new Response(
      JSON.stringify({
        status: "ok",
        query: cleanQuery,
        count: results.length,
        results,
      }),
      {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          "Content-Type": "application/json",
          ...(results.length > 0
            ? {
                "Cache-Control": `public, max-age=${CACHE_TTL_SECONDS}, s-maxage=${CACHE_TTL_SECONDS}`,
                "X-Cache": "MISS",
                "X-Cache-TTL": "30-Days",
              }
            : { "Cache-Control": "no-store" }),
        },
      }
    );

    if (results.length > 0) {
      context.waitUntil(cache.put(cacheKey, finalResponse.clone()));
    }

    return finalResponse;
  } catch (err) {
    return new Response(
      JSON.stringify({ status: "error", message: err.message, results: [] }),
      { status: 500, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
    );
  }
}
