import { getSetting, setSetting } from "@/lib/storage/db";

// Calls to this app's own server routes, authenticated with the booth PIN.

export const PIN_KEY = "boothPin";
const PIN_HEADER = "x-booth-pin";

export type BoothErrorKind = "offline" | "bad-pin" | "no-pin" | "not-connected" | "not-configured" | "server";

export class BoothError extends Error {
  constructor(
    public kind: BoothErrorKind,
    message: string,
  ) {
    super(message);
  }
}

export const getPin = () => getSetting<string>(PIN_KEY);
export const setPin = (pin: string) => setSetting(PIN_KEY, pin);

export async function boothPost<T>(path: string, pin?: string): Promise<T> {
  const usePin = pin ?? (await getPin());
  if (!usePin) throw new BoothError("no-pin", "Enter the booth PIN in Booth settings.");
  let res: Response;
  try {
    res = await fetch(path, { method: "POST", headers: { [PIN_HEADER]: usePin }, cache: "no-store" });
  } catch {
    throw new BoothError("offline", "No internet connection.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data as T;
  if (data.error === "bad-pin") throw new BoothError("bad-pin", "Wrong booth PIN.");
  if (data.error === "not-connected") throw new BoothError("not-connected", data.message ?? "Google Drive is not connected.");
  if (data.error === "not-configured") throw new BoothError("not-configured", data.message ?? "The server is not set up yet.");
  throw new BoothError("server", data.message ?? `Server error (${res.status}).`);
}

let cached: { accessToken: string; expiresAt: number } | null = null;

/** A Drive access token, reused until a minute before it expires. */
export async function driveToken() {
  if (cached && cached.expiresAt - Date.now() > 60_000) return cached.accessToken;
  cached = await boothPost<{ accessToken: string; expiresAt: number }>("/api/google/token");
  return cached.accessToken;
}

export function forgetDriveToken() {
  cached = null;
}
