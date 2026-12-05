import { requirePin } from "@/lib/server/pin";
import { accessToken, NotConnectedError } from "@/lib/server/google";

/**
 * Hands a booth a short-lived (1 hour) Drive access token so it can upload
 * straight to Google Drive. The long-lived refresh token never leaves the server.
 */
export async function POST(request: Request) {
  const denied = requirePin(request);
  if (denied) return denied;
  try {
    return Response.json(await accessToken(), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof NotConnectedError) {
      return Response.json({ error: "not-connected", message: err.message }, { status: 409 });
    }
    console.error("Token refresh failed:", (err as Error).message);
    return Response.json({ error: "google-error" }, { status: 502 });
  }
}
