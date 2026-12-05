import { blobStore, readGrant } from "@/lib/server/secrets";

// TEMPORARY: checks the Netlify Blobs 404 workaround. Reports only timings and
// whether a Google sign-in exists (no secret values). Remove once confirmed.

async function step(name: string, fn: () => Promise<unknown>) {
  const t0 = Date.now();
  try {
    const value = await Promise.race([
      fn(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timed out after 6000 ms")), 6000)),
    ]);
    return { step: name, ok: true, ms: Date.now() - t0, result: value === null ? "null" : typeof value };
  } catch (err) {
    return { step: name, ok: false, ms: Date.now() - t0, error: `${(err as Error).name}: ${(err as Error).message}`.slice(0, 200) };
  }
}

export async function GET() {
  const steps = [
    await step("missing key", () => blobStore().get("does-not-exist")),
    await step("readGrant (exists?)", async () => Boolean(await readGrant())),
  ];
  return Response.json({ steps }, { headers: { "Cache-Control": "no-store" } });
}
