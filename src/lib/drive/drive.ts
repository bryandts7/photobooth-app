import { driveToken, forgetDriveToken } from "./booth-api";

// Google Drive REST calls, made straight from the browser with a short-lived token.
// Folder layout: Photobooth / <event> / <session>. Event folders are shared
// "anyone with the link can view"; session folders inherit that.

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const FOLDER = "application/vnd.google-apps.folder";
const SIMPLE_UPLOAD_MAX = 5 * 1024 * 1024;

export const folderUrl = (id: string) => `https://drive.google.com/drive/folders/${id}`;

export class DriveError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call(url: string, init: RequestInit = {}, retried = false): Promise<Response> {
  const token = await driveToken();
  const res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
  if (res.status === 401 && !retried) {
    forgetDriveToken();
    return call(url, init, true);
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new DriveError(res.status, data?.error?.message ?? `Google Drive error ${res.status}`);
  }
  return res;
}

const json = async <T>(url: string, init?: RequestInit) => (await call(url, init)).json() as Promise<T>;

const jsonBody = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const quote = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

export interface DriveFolder {
  id: string;
  name: string;
  createdTime?: string;
}

async function listFolders(q: string) {
  const params = new URLSearchParams({
    q: `${q} and mimeType=${quote(FOLDER)} and trashed=false`,
    fields: "files(id,name,createdTime)",
    orderBy: "createdTime desc",
    pageSize: "100",
  });
  return (await json<{ files: DriveFolder[] }>(`${API}/files?${params}`)).files;
}

/** The app's top-level "Photobooth" folder, created on first use. */
export async function rootFolder() {
  const [existing] = await listFolders("appProperties has { key='photobooth' and value='root' }");
  if (existing) return existing;
  return json<DriveFolder>(`${API}/files?fields=id,name`, jsonBody({ name: "Photobooth", mimeType: FOLDER, appProperties: { photobooth: "root" } }));
}

export async function listEvents() {
  const root = await rootFolder();
  return listFolders(`${quote(root.id)} in parents`);
}

/** Creates an event folder that anyone with a link can view. */
export async function createEvent(name: string) {
  const root = await rootFolder();
  const folder = await json<DriveFolder>(
    `${API}/files?fields=id,name,createdTime`,
    jsonBody({ name, mimeType: FOLDER, parents: [root.id], appProperties: { photobooth: "event" } }),
  );
  await call(`${API}/files/${folder.id}/permissions`, jsonBody({ type: "anyone", role: "reader", allowFileDiscovery: false }));
  return folder;
}

/** IDs reserved now and used later as folder IDs, so QR links work offline. */
export async function generateIds(count: number) {
  const params = new URLSearchParams({ count: String(count), space: "drive", type: "files" });
  return (await json<{ ids: string[] }>(`${API}/files/generateIds?${params}`)).ids;
}

/**
 * Creates a session folder, using `id` if given. Creating the same ID twice
 * returns 409, which means an earlier attempt already made it.
 */
export async function createFolder(name: string, parentId: string, id?: string) {
  try {
    const folder = await json<DriveFolder>(
      `${API}/files?fields=id,name`,
      jsonBody({ ...(id ? { id } : {}), name, mimeType: FOLDER, parents: [parentId], appProperties: { photobooth: "session" } }),
    );
    return folder.id;
  } catch (err) {
    if (id && err instanceof DriveError && err.status === 409) return id;
    throw err;
  }
}

/** Uploads a file into a folder and returns its Drive ID. */
export async function uploadFile(parentId: string, name: string, blob: Blob) {
  const metadata = { name, parents: [parentId] };
  const type = blob.type || "application/octet-stream";

  if (blob.size <= SIMPLE_UPLOAD_MAX) {
    const boundary = `photobooth-${crypto.randomUUID()}`;
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
      `--${boundary}\r\nContent-Type: ${type}\r\n\r\n`,
      blob,
      `\r\n--${boundary}--`,
    ]);
    const file = await json<{ id: string }>(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body,
    });
    return file.id;
  }

  // Larger files: resumable upload (start a session, then send the bytes).
  const start = await call(`${UPLOAD}/files?uploadType=resumable&fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": type },
    body: JSON.stringify(metadata),
  });
  const location = start.headers.get("Location");
  if (!location) throw new DriveError(0, "Google Drive did not return an upload address.");
  const res = await fetch(location, { method: "PUT", headers: { "Content-Type": type }, body: blob });
  if (!res.ok) throw new DriveError(res.status, `Upload failed (${res.status})`);
  return ((await res.json()) as { id: string }).id;
}
