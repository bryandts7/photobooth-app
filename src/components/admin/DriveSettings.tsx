"use client";

import { useCallback, useEffect, useState } from "react";
import { BOOTH_CONFIG } from "@/config";
import { BoothError, boothPost, getPin, setPin } from "@/lib/drive/booth-api";
import { createEvent, folderUrl, listEvents, type DriveFolder } from "@/lib/drive/drive";
import { getDriveEvent, RESERVE_LOW, reservedCount, setDriveEvent, topUpReservedIds } from "@/lib/drive/event";

type Status =
  | { state: "loading" }
  | { state: "no-pin" }
  | { state: "error"; message: string }
  | { state: "ready"; googleConnected: boolean };

const GOOGLE_RESULTS: Record<string, string> = {
  connected: "Google Drive connected.",
  denied: "Google sign-in was cancelled.",
  "bad-state": "Sign-in expired or was started elsewhere. Try again.",
  "no-refresh-token": "Google didn't grant offline access. Remove the app at myaccount.google.com/permissions and connect again.",
  error: "Google sign-in failed. Check the server settings and try again.",
};

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

export default function DriveSettings({ onChange }: { onChange: () => void }) {
  const [status, setStatus] = useState<Status>({ state: "loading" });
  const [pinInput, setPinInput] = useState("");
  const [event, setEvent] = useState<DriveFolder | null>(null);
  const [events, setEvents] = useState<DriveFolder[] | null>(null);
  const [picked, setPicked] = useState("");
  const [newName, setNewName] = useState<string>(BOOTH_CONFIG.eventName);
  const [reserved, setReserved] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setEvent((await getDriveEvent()) ?? null);
    setReserved(await reservedCount());
    try {
      const res = await boothPost<{ googleConnected: boolean }>("/api/booth/check");
      setStatus({ state: "ready", googleConnected: res.googleConnected });
      if (res.googleConnected) {
        const list = await listEvents();
        setEvents(list);
        setPicked((p) => p || list[0]?.id || "");
      }
    } catch (err) {
      if (err instanceof BoothError && err.kind === "no-pin") setStatus({ state: "no-pin" });
      else setStatus({ state: "error", message: errorText(err) });
    }
  }, []);

  useEffect(() => {
    // Show the result of a Google sign-in redirect once, then tidy the address bar.
    const result = new URLSearchParams(window.location.search).get("google");
    if (result) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMessage(GOOGLE_RESULTS[result] ?? GOOGLE_RESULTS.error);
      window.history.replaceState(null, "", window.location.pathname);
    }
    void getPin().then((pin) => setPinInput(pin ?? ""));
    void load();
  }, [load]);

  const run = async (label: string, task: () => Promise<string | void>) => {
    setBusy(label);
    setMessage(null);
    try {
      const result = await task();
      if (result) setMessage(result);
    } catch (err) {
      setMessage(errorText(err));
    } finally {
      setBusy(null);
      await load();
      onChange();
    }
  };

  const savePin = () =>
    run("pin", async () => {
      const pin = pinInput.trim();
      await boothPost("/api/booth/check", pin); // throws "Wrong booth PIN." if wrong
      await setPin(pin);
      return "PIN saved on this laptop.";
    });

  const connect = () =>
    run("connect", async () => {
      const { url } = await boothPost<{ url: string }>("/api/google/connect");
      window.location.href = url;
    });

  const disconnect = () =>
    run("disconnect", async () => {
      if (!window.confirm("Disconnect Google Drive? Booths stop uploading until it's connected again.")) return;
      await boothPost("/api/google/disconnect");
      return "Google Drive disconnected.";
    });

  const chooseEvent = (folder: DriveFolder) =>
    run("event", async () => {
      await setDriveEvent(folder);
      const count = await topUpReservedIds();
      return `This booth now saves to "${folder.name}" (${count} QR links ready).`;
    });

  const create = () =>
    run("create", async () => {
      const name = newName.trim();
      if (!name) return "Enter an event name.";
      const folder = await createEvent(name);
      await setDriveEvent(folder);
      const count = await topUpReservedIds();
      return `Created "${name}" and selected it (${count} QR links ready).`;
    });

  const connected = status.state === "ready" && status.googleConnected;

  return (
    <section className="admin-card">
      <h2 className="panel-title">Google Drive</h2>

      <label className="field">
        <span className="field-label">Booth PIN</span>
        <div className="row">
          <input
            className="text-input wide"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && savePin()}
          />
          <button className="btn" disabled={busy !== null || !pinInput.trim()} onClick={savePin}>
            {busy === "pin" ? "Checking…" : "Save PIN"}
          </button>
        </div>
      </label>
      <p className="panel-hint">The PIN set on the server (BOOTH_PIN). Entered once per laptop.</p>

      <ul className="status-list">
        {status.state === "loading" && <li className="wait">Checking…</li>}
        {status.state === "no-pin" && <li className="warn">Enter the booth PIN to connect this laptop</li>}
        {status.state === "error" && <li className="bad">{status.message}</li>}
        {status.state === "ready" && (
          <li className={status.googleConnected ? "ok" : "warn"}>
            {status.googleConnected ? "Google Drive connected" : "Google Drive not connected"}
          </li>
        )}
        {event ? (
          <li className="ok">
            Event: <strong>{event.name}</strong>{" "}
            <a href={folderUrl(event.id)} target="_blank" rel="noreferrer">
              open in Drive
            </a>
          </li>
        ) : (
          <li className="warn">No event chosen, so strips print without a QR code</li>
        )}
        {event && (
          <li className={reserved >= RESERVE_LOW ? "ok" : reserved > 0 ? "warn" : "bad"}>
            {reserved} QR links ready for offline use
          </li>
        )}
      </ul>

      {status.state === "ready" && (
        <div className="row">
          {!status.googleConnected ? (
            <button className="btn btn-primary" disabled={busy !== null} onClick={connect}>
              {busy === "connect" ? "Opening Google…" : "Connect Google Drive"}
            </button>
          ) : (
            <button className="btn btn-ghost" disabled={busy !== null} onClick={disconnect}>
              Disconnect
            </button>
          )}
          {event && connected && (
            <button className="btn" disabled={busy !== null} onClick={() => run("reserve", async () => `${await topUpReservedIds(true)} QR links ready.`)}>
              {busy === "reserve" ? "Reserving…" : "Reserve more links"}
            </button>
          )}
        </div>
      )}

      {connected && (
        <>
          <h3 className="admin-subtitle">Event</h3>
          {events && events.length > 0 && (
            <div className="row">
              <select className="select" value={picked} onChange={(e) => setPicked(e.target.value)} aria-label="Existing event">
                {events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
              <button
                className="btn"
                disabled={busy !== null || !picked || picked === event?.id}
                onClick={() => chooseEvent(events.find((e) => e.id === picked)!)}
              >
                Use this event
              </button>
            </div>
          )}
          <div className="row">
            <input
              className="text-input wide"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              aria-label="New event name"
              placeholder="Event name"
            />
            <button className="btn" disabled={busy !== null} onClick={create}>
              {busy === "create" ? "Creating…" : "Create new event"}
            </button>
          </div>
          <p className="panel-hint">
            Create the event once, on any laptop; the other booths pick it from the list. Its Drive folder is viewable
            by anyone with a link, and each session gets its own folder inside it.
          </p>
        </>
      )}

      {message && <p className="panel-note">{message}</p>}
    </section>
  );
}
