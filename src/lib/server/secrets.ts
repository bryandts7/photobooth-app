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
  return ((await getStore("photobooth").get(KEY, { type: "json" })) as GoogleGrant | null) ?? null;
}

export async function writeGrant(grant: GoogleGrant) {
  if (useFile) {
    await fs.mkdir(path.dirname(devFile), { recursive: true });
    await fs.writeFile(devFile, JSON.stringify(grant), { mode: 0o600 });
    return;
  }
  await getStore("photobooth").setJSON(KEY, grant);
}

export async function deleteGrant() {
  if (useFile) {
    await fs.rm(devFile, { force: true });
    return;
  }
  await getStore("photobooth").delete(KEY);
}
