import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { getStore } from "@netlify/blobs";

// Where the Google refresh token lives. On Netlify: a private Netlify Blobs
// store. In local development: a git-ignored file, since Blobs needs Netlify.

export interface GoogleGrant {
  refreshToken: string;
  connectedAt: number;
}

const KEY = "google-grant";

/**
 * On Netlify, @netlify/blobs hangs when it discards the body of a 404 (missing
 * key), so reading a key that doesn't exist yet never returns. Handing it a
 * fresh, bodiless 404 avoids that path.
 */
const blobsFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  if (res.status === 404) return new Response(null, { status: 404, headers: res.headers });
  return res;
};

export const blobStore = () => getStore({ name: "photobooth", fetch: blobsFetch });
const STORE_TIMEOUT_MS = 8000;

/** Fails with a clear error instead of hanging until the platform's 504. */
function withTimeout<T>(promise: Promise<T>, what: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Netlify Blobs ${what} timed out after ${STORE_TIMEOUT_MS / 1000} s`)), STORE_TIMEOUT_MS),
    ),
  ]);
}
const devFile = path.join(process.cwd(), ".booth-secrets", `${KEY}.json`);
const useFile = process.env.NODE_ENV === "development";

export async function readGrant(): Promise<GoogleGrant | null> {
  if (useFile) {
    try {
      return JSON.parse(await fs.readFile(devFile, "utf8")) as GoogleGrant;
    } catch {
      return null;
    }
  }
  return ((await withTimeout(blobStore().get(KEY, { type: "json" }), "read")) as GoogleGrant | null) ?? null;
}

export async function writeGrant(grant: GoogleGrant) {
  if (useFile) {
    await fs.mkdir(path.dirname(devFile), { recursive: true });
    await fs.writeFile(devFile, JSON.stringify(grant), { mode: 0o600 });
    return;
  }
  await withTimeout(blobStore().setJSON(KEY, grant), "write");
}

export async function deleteGrant() {
  if (useFile) {
    await fs.rm(devFile, { force: true });
    return;
  }
  await withTimeout(blobStore().delete(KEY), "delete");
}
