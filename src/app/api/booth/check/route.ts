import { requirePin } from "@/lib/server/pin";
import { readGrant } from "@/lib/server/secrets";

/** Lets a laptop check its PIN and whether Google Drive is connected. */
export async function POST(request: Request) {
  const denied = requirePin(request);
  if (denied) return denied;
  try {
    const grant = await readGrant();
    return Response.json({ ok: true, googleConnected: Boolean(grant), connectedAt: grant?.connectedAt ?? null });
  } catch (err) {
    console.error("Reading the Google sign-in failed:", (err as Error).message);
    return Response.json({ error: "storage", message: `Server storage unavailable: ${(err as Error).message}` }, { status: 500 });
  }
}
