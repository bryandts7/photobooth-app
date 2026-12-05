import "server-only";
import { readGrant, deleteGrant } from "./secrets";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const STATE_COOKIE = "google_oauth_state";

function credentials() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not set.");
  return { clientId, clientSecret };
}

/** Must exactly match an "Authorized redirect URI" on the Google OAuth client. */
export const redirectUri = (request: Request) => `${new URL(request.url).origin}/api/google/callback`;

export function authUrl(request: Request, state: string) {
  const params = new URLSearchParams({
    client_id: credentials().clientId,
    redirect_uri: redirectUri(request),
    response_type: "code",
    scope: DRIVE_SCOPE,
    // offline + consent so Google always returns a refresh token.
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
}

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(`Google token error: ${data.error ?? res.status}`);
    (err as Error & { code?: string }).code = data.error;
    throw err;
  }
  return data as TokenResponse;
}

export async function exchangeCode(request: Request, code: string) {
  const { clientId, clientSecret } = credentials();
  return tokenRequest({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri(request),
    grant_type: "authorization_code",
  });
}

export class NotConnectedError extends Error {}

/** A fresh, short-lived access token from the stored refresh token. */
export async function accessToken() {
  const grant = await readGrant();
  if (!grant) throw new NotConnectedError("Google Drive is not connected.");
  const { clientId, clientSecret } = credentials();
  try {
    const data = await tokenRequest({
      refresh_token: grant.refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    });
    return { accessToken: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  } catch (err) {
    // Revoked or expired (e.g. the 7-day limit while the OAuth app is in Testing).
    if ((err as { code?: string }).code === "invalid_grant") {
      await deleteGrant();
      throw new NotConnectedError("Google sign-in expired. Connect Google Drive again.");
    }
    throw err;
  }
}

export async function revoke() {
  const grant = await readGrant();
  if (grant) {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: grant.refreshToken }),
    }).catch(() => undefined);
  }
  await deleteGrant();
}
