import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

export const PIN_HEADER = "x-booth-pin";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Returns an error response unless the request carries the booth PIN.
 * Fails closed: with no BOOTH_PIN configured, nothing is allowed.
 */
export function requirePin(request: Request): Response | null {
  const expected = process.env.BOOTH_PIN;
  if (!expected) {
    return Response.json({ error: "not-configured", message: "BOOTH_PIN is not set on the server." }, { status: 500 });
  }
  const given = request.headers.get(PIN_HEADER) ?? "";
  // Compare digests so the check takes the same time whatever the input.
  if (!timingSafeEqual(digest(given), digest(expected))) {
    return Response.json({ error: "bad-pin" }, { status: 401 });
  }
  return null;
}
