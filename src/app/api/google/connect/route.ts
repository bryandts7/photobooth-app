import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { requirePin } from "@/lib/server/pin";
import { authUrl, STATE_COOKIE } from "@/lib/server/google";

/** Starts Google sign-in. Returns the Google URL; the browser then goes there. */
export async function POST(request: Request) {
  const denied = requirePin(request);
  if (denied) return denied;
  // Random state, checked in the callback, so only a sign-in started here
  // (behind the PIN) can save a Google account.
  const state = randomBytes(24).toString("base64url");
  (await cookies()).set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV !== "development",
    sameSite: "lax",
    path: "/api/google",
    maxAge: 600,
  });
  try {
    return Response.json({ url: authUrl(request, state) });
  } catch (err) {
    return Response.json({ error: "not-configured", message: (err as Error).message }, { status: 500 });
  }
}
