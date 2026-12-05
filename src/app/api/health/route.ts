import { getStore } from "@netlify/blobs";
import { readGrant } from "@/lib/server/secrets";

// TEMPORARY diagnostics for the Netlify Blobs timeout. Reports only yes/no
// flags and timings (no secret values), using a throwaway test key.
// Remove once storage works.

const withTimeout = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms))]);

async function step(name: string, fn: () => Promise<unknown>) {
  const t0 = Date.now();
  try {
    await withTimeout(fn(), 5000);
    return { step: name, ok: true, ms: Date.now() - t0 };
  } catch (err) {
    return { step: name, ok: false, ms: Date.now() - t0, error: `${(err as Error).name}: ${(err as Error).message}`.slice(0, 300) };
  }
}

export async function GET() {
  const g = globalThis as { netlifyBlobsContext?: unknown };
  const env = {
    nodeEnv: process.env.NODE_ENV,
    node: process.version,
    hasBlobsContextEnv: Boolean(process.env.NETLIFY_BLOBS_CONTEXT),
    hasBlobsContextGlobal: Boolean(g.netlifyBlobsContext),
    hasGoogleClientId: Boolean(process.env.GOOGLE_CLIENT_ID),
    hasGoogleClientSecret: Boolean(process.env.GOOGLE_CLIENT_SECRET),
    hasBoothPin: Boolean(process.env.BOOTH_PIN),
    netlifyContext: process.env.CONTEXT ?? null,
    siteIdPresent: Boolean(process.env.SITE_ID),
  };
  const steps = [];
  let store: ReturnType<typeof getStore> | null = null;
  steps.push(await step("getStore", async () => void (store = getStore("photobooth-health"))));
  if (store) {
    const s = store as ReturnType<typeof getStore>;
    steps.push(await step("set", () => s.set("ping", String(Date.now()))));
    steps.push(await step("get", () => s.get("ping")));
    steps.push(await step("get strong", () => s.get("ping", { consistency: "strong" })));
  }
  // The exact code path /api/booth/check uses; reports only whether a sign-in exists.
  let grantExists: boolean | null = null;
  steps.push(await step("readGrant", async () => void (grantExists = Boolean(await readGrant()))));
  return Response.json({ env, steps, grantExists }, { headers: { "Cache-Control": "no-store" } });
}
