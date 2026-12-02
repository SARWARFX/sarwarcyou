const REPO_ID = "SARWARFX/stream-directory";
const CATEGORIES = ["Video Clips", "Photographs", "Shorts", "bandhobiz"];

async function fetchPaginatedCategory(category, headers) {
  const baseUrl = `https://huggingface.co/api/datasets/${REPO_ID}/tree/main/${encodeURIComponent(category)}?recursive=true&expand=true`;
  let allItems = [];
  let nextUrl = baseUrl;

  while (nextUrl) {
    const res = await fetch(nextUrl, { headers });
    if (!res.ok) {
      throw new Error(`Catalog upstream error (${category}): ${res.status}`);
    }
    const items = await res.json();
    allItems = allItems.concat(items);

    const linkHeader = res.headers.get("link") || res.headers.get("Link");
    if (linkHeader) {
      const match = linkHeader.match(/<([^>]+)>;\s*rel="next"/);
      nextUrl = match ? match[1] : null;
    } else {
      nextUrl = null;
    }
  }

  return allItems;
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }

  const headers = {
    Accept: "application/json",
  };
  if (env.HF_TOKEN) {
    headers["Authorization"] = `Bearer ${env.HF_TOKEN}`;
  }

  try {
    const results = await Promise.all(
      CATEGORIES.map((category) => fetchPaginatedCategory(category, headers))
    );
    const items = results.flat();

    return new Response(JSON.stringify({ items }), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=60, s-maxage=60",
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "Failed to load catalog" }),
      {
        status: 502,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
