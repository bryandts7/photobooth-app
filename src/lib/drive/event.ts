import { getSetting, setSetting } from "@/lib/storage/db";
import { generateIds, type DriveFolder } from "./drive";

// The Drive event this laptop saves into, and its pool of reserved folder IDs.

const EVENT_KEY = "driveEvent";
const IDS_KEY = "reservedFolderIds";

/** Reserve more when fewer than this are left. */
export const RESERVE_LOW = 50;
const RESERVE_TARGET = 200;

export const getDriveEvent = () => getSetting<DriveFolder>(EVENT_KEY);
export const setDriveEvent = (event: DriveFolder) => setSetting(EVENT_KEY, { id: event.id, name: event.name });

export async function reservedCount() {
  return ((await getSetting<string[]>(IDS_KEY)) ?? []).length;
}

/** Takes one reserved ID for a new session folder, or undefined if none are left. */
export async function takeReservedId() {
  const ids = (await getSetting<string[]>(IDS_KEY)) ?? [];
  const id = ids.shift();
  await setSetting(IDS_KEY, ids);
  return id;
}

/** Tops the pool up to 200 if it's running low. Needs internet. */
export async function topUpReservedIds(force = false) {
  const ids = (await getSetting<string[]>(IDS_KEY)) ?? [];
  if (!force && ids.length >= RESERVE_LOW) return ids.length;
  const fresh = await generateIds(RESERVE_TARGET - ids.length);
  // Re-read in case a session took one meanwhile.
  const current = (await getSetting<string[]>(IDS_KEY)) ?? [];
  const merged = [...current, ...fresh.filter((id) => !current.includes(id))];
  await setSetting(IDS_KEY, merged);
  return merged.length;
}
