"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  BOOTH_NAME_KEY,
  getBoothName,
  listSessions,
  saveSession,
  setSetting,
  type SessionRecord,
} from "@/lib/storage/db";
import {
  BACKUP_LABELS,
  backupSession,
  backupSupported,
  chooseBackupFolder,
  ensurePermission,
  getBackupFolder,
} from "@/lib/storage/backup";
import { folderUrl } from "@/lib/drive/drive";
import { uploadNow } from "@/lib/drive/uploader";
import DriveSettings from "./DriveSettings";
import PrintSettings from "./PrintSettings";

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const sessionSize = (s: SessionRecord) => s.files.reduce((n, f) => n + f.blob.size, 0);
const UPLOAD_LABELS: Record<SessionRecord["upload"]["status"], string> = {
  waiting: "Waiting",
  uploaded: "Uploaded",
  failed: "Failed, will retry",
};

interface FolderState {
  name: string;
  permission: PermissionState;
}

export default function Admin() {
  const [booth, setBooth] = useState("");
  const [folder, setFolder] = useState<FolderState | null>(null);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setBooth(await getBoothName());
    const handle = await getBackupFolder();
    setFolder(handle ? { name: handle.name, permission: await handle.queryPermission({ mode: "readwrite" }) } : null);
    setSessions(await listSessions());
    if (navigator.storage?.estimate) {
      const { usage = 0, quota = 0 } = await navigator.storage.estimate();
      setStorage({ usage, quota, persisted: (await navigator.storage.persisted?.()) ?? false });
    }
  }, []);

  useEffect(() => {
    // Loads from the browser's database once on open.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const saveBooth = async (value: string) => {
    const name = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
    setBooth(name);
    if (name) await setSetting(BOOTH_NAME_KEY, name);
  };

  const run = async (label: string, task: () => Promise<string | void>) => {
    setBusy(label);
    setMessage(null);
    try {
      const result = await task();
      if (result) setMessage(result);
    } catch (err) {
      // Closing the folder picker throws AbortError; that's not a failure.
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        setMessage(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setBusy(null);
      await refresh();
    }
  };

  const notBackedUp = sessions.filter((s) => s.backup.status !== "saved");
  const notUploaded = sessions.filter((s) => s.upload.status !== "uploaded");

  const backUpMissing = () =>
    run("backup", async () => {
      const handle = await getBackupFolder();
      if (!handle || !(await ensurePermission(handle, true))) return "Allow access to the backup folder first.";
      let saved = 0;
      for (const s of notBackedUp) {
        s.backup = await backupSession(s, { ask: false });
        await saveSession(s);
        if (s.backup.status === "saved") saved++;
      }
      return `Backed up ${saved} of ${notBackedUp.length} sessions.`;
    });

  return (
    <div className="admin">
      <header className="admin-header">
        <h1>Booth settings</h1>
        <Link className="btn btn-ghost" href="/">
          Back to booth
        </Link>
      </header>

      <section className="admin-card">
        <h2 className="panel-title">This booth</h2>
        <label className="field">
          <span className="field-label">Booth name</span>
          <input
            className="text-input"
            value={booth}
            onChange={(e) => void saveBooth(e.target.value)}
            maxLength={3}
            aria-describedby="booth-hint"
          />
        </label>
        <p id="booth-hint" className="panel-hint">
          Use a different name on each laptop (A, B…). Sessions are named {booth || "A"}-001, {booth || "A"}-002…
        </p>
      </section>

      <DriveSettings onChange={() => void refresh()} />

      <PrintSettings />

      <section className="admin-card">
        <h2 className="panel-title">Backup folder</h2>
        {!backupSupported() ? (
          <p className="panel-error">This browser can&apos;t save to a folder. Use Google Chrome.</p>
        ) : (
          <>
            <p className="panel-hint">
              Every session is also copied here, in a folder per event. Pick a folder on this laptop, e.g. Pictures.
            </p>
            <ul className="status-list">
              {folder ? (
                <li className={folder.permission === "granted" ? "ok" : "warn"}>
                  <strong>{folder.name}</strong>
                  {folder.permission === "granted" ? " (access allowed)" : " (Chrome needs you to allow access again)"}
                </li>
              ) : (
                <li className="warn">No folder chosen</li>
              )}
            </ul>
            <div className="row">
              <button
                className="btn"
                disabled={busy !== null}
                onClick={() => run("choose", async () => void (await chooseBackupFolder()))}
              >
                {folder ? "Change folder" : "Choose folder"}
              </button>
              {folder && folder.permission !== "granted" && (
                <button
                  className="btn btn-primary"
                  disabled={busy !== null}
                  onClick={() =>
                    run("allow", async () => {
                      const handle = await getBackupFolder();
                      if (handle && !(await ensurePermission(handle, true))) return "Access was not allowed.";
                    })
                  }
                >
                  Allow access
                </button>
              )}
              {folder && notBackedUp.length > 0 && (
                <button className="btn" disabled={busy !== null} onClick={backUpMissing}>
                  {busy === "backup" ? "Backing up…" : `Back up ${notBackedUp.length} missing`}
                </button>
              )}
            </div>
          </>
        )}
        {message && <p className="panel-note">{message}</p>}
      </section>

      <section className="admin-card">
        <div className="admin-card-head">
          <h2 className="panel-title">Sessions on this laptop ({sessions.length})</h2>
          {notUploaded.length > 0 && (
            <button className="btn" disabled={busy !== null} onClick={() => run("upload", async () => void (await uploadNow()))}>
              {busy === "upload" ? "Uploading…" : `Upload ${notUploaded.length} now`}
            </button>
          )}
        </div>
        {storage && (
          <p className="panel-hint">
            Using {mb(storage.usage)} of browser storage.{" "}
            {storage.persisted ? (
              "Chrome won't clear it automatically."
            ) : (
              <>
                Chrome may clear it if the disk gets full.{" "}
                <button className="btn btn-link inline" onClick={() => run("persist", async () => void (await navigator.storage.persist()))}>
                  Keep it
                </button>
              </>
            )}
          </p>
        )}
        {sessions.length === 0 ? (
          <p className="panel-hint">No sessions yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="session-table">
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Time</th>
                  <th>Size</th>
                  <th>Backup</th>
                  <th>Google Drive</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <strong>{s.label}</strong>
                      <small>{s.eventName}</small>
                    </td>
                    <td>{new Date(s.createdAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</td>
                    <td>{mb(sessionSize(s))}</td>
                    <td className={s.backup.status === "saved" ? "ok" : "warn"} title={s.backup.error}>
                      {BACKUP_LABELS[s.backup.status]}
                    </td>
                    <td className={s.upload.status === "uploaded" ? "ok" : s.upload.status === "failed" ? "warn" : ""}>
                      {s.upload.status === "uploaded" && s.driveFolderId ? (
                        <a href={folderUrl(s.driveFolderId)} target="_blank" rel="noreferrer">
                          Uploaded, open
                        </a>
                      ) : (
                        <>
                          {UPLOAD_LABELS[s.upload.status]}
                          {s.upload.lastError && <small>{s.upload.lastError}</small>}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
