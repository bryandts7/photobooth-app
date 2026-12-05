import { requirePin } from "@/lib/server/pin";
import { revoke } from "@/lib/server/google";

/** Signs the app out of Google Drive and revokes its access. */
export async function POST(request: Request) {
  const denied = requirePin(request);
  if (denied) return denied;
  await revoke();
  return Response.json({ ok: true });
}
