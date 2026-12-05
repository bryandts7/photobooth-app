import { getStore } from "@netlify/blobs";

// TEMPORARY diagnostics for the Netlify Blobs timeout. Records the HTTP status
// Netlify Blobs returns for a few probe reads (paths without query strings, no
// tokens or secret values) and stops the client's retries so it answers fast.
// Remove once storage works.

interface Seen {
  method: string;
  path: string;
  status: number;
  body?: string;
}

function recorder(seen: Seen[]) {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const res = await fetch(input, init);
    const entry: Seen = { method: init?.method ?? "GET", path: `${url.host}${url.pathname}`.slice(0, 160), status: res.status };
    if (res.status >= 400 && res.status !== 404) {
      entry.body = (await res.text().catch(() => "")).slice(0, 200);
      seen.push(entry);
      // 400 is not retried by the client, so the probe ends here.
      return new Response(null, { status: 400 });
    }
    seen.push(entry);
    return res;
  };
}

async function probe(name: string, fn: (store: (n: string) => ReturnType<typeof getStore>) => Promise<unknown>) {
  const seen: Seen[] = [];
  const t0 = Date.now();
  let result: string;
  try {
    const value = await Promise.race([
      fn((n) => getStore({ name: n, fetch: recorder(seen) as typeof fetch })),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timed out after 6000 ms")), 6000)),
    ]);
    result = value === null ? "null" : typeof value;
  } catch (err) {
    result = `${(err as Error).name}: ${(err as Error).message}`.slice(0, 200);
  }
  return { probe: name, ms: Date.now() - t0, result, requests: seen };
}

export async function GET() {
  const probes = [
    await probe("photobooth/google-grant json", (s) => s("photobooth").get("google-grant", { type: "json" })),
    await probe("photobooth/google-grant text", (s) => s("photobooth").get("google-grant")),
    await probe("photobooth-health/missing-key", (s) => s("photobooth-health").get("missing-key")),
    await probe("photobooth set probe", (s) => s("photobooth").set("probe", "1")),
    await probe("photobooth-booth/google-grant json", (s) => s("photobooth-booth").get("google-grant", { type: "json" })),
  ];
  return Response.json({ probes }, { headers: { "Cache-Control": "no-store" } });
}
