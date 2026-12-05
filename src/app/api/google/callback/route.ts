import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { exchangeCode, STATE_COOKIE } from "@/lib/server/google";
import { writeGrant } from "@/lib/server/secrets";

const back = (request: Request, result: string) =>
  Response.redirect(new URL(`/admin?google=${result}`, request.url), 303);

/** Google sends the browser back here after sign-in. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const store = await cookies();
  const expected = store.get(STATE_COOKIE)?.value ?? "";
  store.delete({ name: STATE_COOKIE, path: "/api/google" });

  const state = params.get("state") ?? "";
  const sameState =
    expected.length > 0 &&
    state.length === expected.length &&
    timingSafeEqual(Buffer.from(state), Buffer.from(expected));
  if (!sameState) return back(request, "bad-state");
  if (params.get("error")) return back(request, "denied");

  const code = params.get("code");
  if (!code) return back(request, "error");
  try {
    const tokens = await exchangeCode(request, code);
    if (!tokens.refresh_token) return back(request, "no-refresh-token");
    await writeGrant({ refreshToken: tokens.refresh_token, connectedAt: Date.now() });
    return back(request, "connected");
  } catch (err) {
    console.error("Google sign-in failed:", (err as Error).message);
    return back(request, "error");
  }
}
