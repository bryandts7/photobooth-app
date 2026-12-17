"use client";

import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { BOOTH_CONFIG } from "@/config";
import { templatePixelSize, type StripTemplate } from "@/templates";
import { clampAdjust, DEFAULT_ADJUST, type PhotoAdjust } from "@/lib/strip/fit";
import { renderStrip, renderStripToBlob, type Photo } from "@/lib/strip/render";
import { PAPER_MODES, printStrip, rememberedPaper, rememberPaper, type PaperMode } from "@/lib/print/printStrip";
import { renderStripGif } from "@/lib/gif/stripGif";
import { addStoryVideo, finishSession, GIF_FILE, sessionFile, STRIP_FILE, VIDEO_FILE } from "@/lib/session/finish";
import { onSessionChange } from "@/lib/session/events";
import type { VideoClip } from "@/lib/capture/clip";
import { BACKUP_LABELS } from "@/lib/storage/backup";
import { getSession, type SessionRecord } from "@/lib/storage/db";
import { uploadNow } from "@/lib/drive/uploader";
import { drawQrCanvas } from "@/lib/strip/qr";

interface Props {
  template: StripTemplate;
  /** Templates the guest can switch between (all fit the captured photos). */
  templates: StripTemplate[];
  onTemplateChange: (id: string) => void;
  photos: Photo[];
  /** Video clip per slot, for the GIF and the story video. */
  clips: VideoClip[];
  adjusts: PhotoAdjust[];
  setAdjusts: Dispatch<SetStateAction<PhotoAdjust[]>>;
  selected: number;
  onSelect: (index: number) => void;
  onRetake: (index: number) => void;
  onStartOver: () => void;
}

const PREVIEW_SCALE = 0.3;

/** Big on-screen QR so guests can scan their link straight away. */
function ScreenQr({ url }: { url: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => drawQrCanvas(ref.current!, url), [url]);
  return <canvas ref={ref} className="screen-qr" width={240} height={240} aria-label="QR code for your photos" />;
}

const VIDEO_STATUS: Record<NonNullable<SessionRecord["video"]>["status"], { cls: string; text: string }> = {
  making: { cls: "wait", text: "Making the story video…" },
  done: { cls: "ok", text: "Story video ready" },
  failed: { cls: "warn", text: "Story video failed (photos and GIF are fine)" },
  unsupported: { cls: "warn", text: "This browser can't make the story video" },
};

const UPLOAD_STATUS: Record<SessionRecord["upload"]["status"], { cls: string; text: string }> = {
  waiting: { cls: "wait", text: "Uploading to Google Drive…" },
  failed: { cls: "warn", text: "Not uploaded yet, will keep trying" },
  uploaded: { cls: "ok", text: "Uploaded to Google Drive" },
};

/** Small live preview of a template filled with the guest's photos. */
function TemplatePreview({ template, photos, adjusts }: { template: StripTemplate; photos: Photo[]; adjusts: PhotoAdjust[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width, height } = templatePixelSize(template);

  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    ctx.setTransform(PREVIEW_SCALE, 0, 0, PREVIEW_SCALE, 0, 0);
    renderStrip(ctx, template, photos, adjusts);
  }, [template, photos, adjusts]);

  return <canvas ref={ref} width={Math.round(width * PREVIEW_SCALE)} height={Math.round(height * PREVIEW_SCALE)} />;
}

export default function EditStage({
  template,
  templates,
  onTemplateChange,
  photos,
  clips,
  adjusts,
  setAdjusts,
  selected,
  onSelect,
  onRetake,
  onStartOver,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ pointerId: number; slot: number; x: number; y: number } | null>(null);
  const [copies, setCopies] = useState<number>(BOOTH_CONFIG.defaultCopies);
  const [paper, setPaper] = useState<PaperMode>(rememberedPaper);
  const [busy, setBusy] = useState<"finish" | "print" | "download" | "gif" | "video" | null>(null);
  const [printed, setPrinted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set once the guest presses Finish & print; the strip can't be changed after that.
  const [session, setSession] = useState<SessionRecord | null>(null);
  const locked = session !== null;

  const { width, height } = templatePixelSize(template);
  const thumbnails = useMemo(() => photos.map((p) => p.toDataURL("image/jpeg", 0.6)), [photos]);

  useEffect(() => {
    renderStrip(canvasRef.current!.getContext("2d")!, template, photos, adjusts, {
      selected: locked ? null : selected,
      qr: session?.qrUrl,
    });
  }, [template, photos, adjusts, selected, locked, session?.qrUrl]);

  // Follow the background upload of this session.
  const sessionId = session?.id;
  useEffect(() => {
    if (!sessionId) return;
    return onSessionChange(() => {
      void getSession(sessionId).then((s) => s && setSession(s));
    });
  }, [sessionId]);

  // Latest values for the native listeners below without re-binding them.
  const latest = useRef({ selected, photos, template, locked });
  useEffect(() => {
    latest.current = { selected, photos, template, locked };
  });

  const update = (index: number, change: (a: PhotoAdjust) => PhotoAdjust) => {
    const { photos, template, locked } = latest.current;
    if (locked) return;
    setAdjusts((prev) =>
      prev.map((a, i) => (i === index ? clampAdjust(photos[i], template.slots[i], change(a)) : a)),
    );
  };

  /** Converts a pointer position to template pixels and the slot under it. */
  const locate = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scale = canvas.width / rect.width;
    const x = (clientX - rect.left) * scale;
    const y = (clientY - rect.top) * scale;
    const slot = latest.current.template.slots.findIndex(
      (s) => x >= s.x && x <= s.x + s.width && y >= s.y && y <= s.y + s.height,
    );
    return { scale, slot };
  };

  // Wheel must be a non-passive native listener to prevent page zoom on pinch.
  useEffect(() => {
    const canvas = canvasRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (latest.current.locked) return;
      const { scale, slot } = locate(e.clientX, e.clientY);
      const index = slot >= 0 ? slot : latest.current.selected;
      if (slot >= 0) onSelect(slot);
      if (e.ctrlKey) {
        // Trackpad pinch (and ctrl + mouse wheel) zooms.
        update(index, (a) => ({ ...a, zoom: a.zoom * Math.exp(-e.deltaY * 0.01) }));
      } else {
        // Two-finger scroll pans.
        update(index, (a) => ({ ...a, panX: a.panX - e.deltaX * scale, panY: a.panY - e.deltaY * scale }));
      }
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads live values via `latest`
  }, []);

  // Arrow keys nudge, +/- zoom the selected photo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const step = e.shiftKey ? 40 : 8;
      const moves: Record<string, (a: PhotoAdjust) => PhotoAdjust> = {
        ArrowLeft: (a) => ({ ...a, panX: a.panX - step }),
        ArrowRight: (a) => ({ ...a, panX: a.panX + step }),
        ArrowUp: (a) => ({ ...a, panY: a.panY - step }),
        ArrowDown: (a) => ({ ...a, panY: a.panY + step }),
        "+": (a) => ({ ...a, zoom: a.zoom + 0.05 }),
        "=": (a) => ({ ...a, zoom: a.zoom + 0.05 }),
        "-": (a) => ({ ...a, zoom: a.zoom - 0.05 }),
      };
      const move = moves[e.key];
      if (!move) return;
      e.preventDefault();
      update(latest.current.selected, move);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads live values via `latest`
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (locked) return;
    const { slot } = locate(e.clientX, e.clientY);
    if (slot < 0) return;
    onSelect(slot);
    dragRef.current = { pointerId: e.pointerId, slot, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const { scale } = locate(e.clientX, e.clientY);
    const dx = (e.clientX - drag.x) * scale;
    const dy = (e.clientY - drag.y) * scale;
    drag.x = e.clientX;
    drag.y = e.clientY;
    update(drag.slot, (a) => ({ ...a, panX: a.panX + dx, panY: a.panY + dy }));
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const handlePrint = async () => {
    setError(null);
    let current = session;
    if (!current) {
      setBusy("finish");
      try {
        current = await finishSession({ template, photos, clips, adjusts });
        setSession(current);
        void uploadNow();
        // The story video is made in the background; it adds itself to the session and upload.
        void addStoryVideo(current.id, { template, clips, adjusts });
      } catch (err) {
        console.error(err);
        setError("Could not save the photos. Nothing was printed. Please try again.");
        setBusy(null);
        return;
      }
    }
    setBusy("print");
    try {
      await printStrip(sessionFile(current, STRIP_FILE)!, copies, paper, template);
      setPrinted(true);
    } finally {
      setBusy(null);
    }
  };

  const download = async (kind: "download" | "gif" | "video", make: () => Promise<Blob>, ext: string) => {
    setBusy(kind);
    try {
      const blob = await make();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${template.id}-${new Date().toISOString().replace(/[:.]/g, "-")}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setBusy(null);
    }
  };
  // After finishing, download exactly the files that were saved.
  const handleDownload = () =>
    download("download", async () => (session ? sessionFile(session, STRIP_FILE)! : renderStripToBlob(template, photos, adjusts)), "png");
  const handleDownloadGif = () =>
    download("gif", async () => (session ? sessionFile(session, GIF_FILE)! : renderStripGif(template, clips, adjusts)), "gif");
  const videoBlob = session ? sessionFile(session, VIDEO_FILE) : undefined;
  const handleDownloadVideo = () => videoBlob && download("video", async () => videoBlob, "mp4");

  const current = adjusts[selected] ?? DEFAULT_ADJUST;

  return (
    <div className="edit">
      <div className="edit-preview">
        <canvas
          ref={canvasRef}
          className="strip-canvas"
          width={width}
          height={height}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          style={locked ? { cursor: "default" } : undefined}
        />
      </div>

      <aside className="edit-panel">
        <div className="panel-scroll">
          {session && (
            <section className="panel-section">
              <h2 className="panel-title">Session {session.label} saved</h2>
              {session.qrUrl ? (
                <div className="screen-qr-wrap">
                  <ScreenQr url={session.qrUrl} />
                  <p>
                    <strong>Scan for your photos</strong>
                    <br />
                    The same code is on the printed strip. Photos and the GIF appear within a few minutes.
                  </p>
                </div>
              ) : (
                <p className="panel-hint">
                  No QR code on this strip (Google Drive isn&apos;t set up on this booth). The photos are saved and can be
                  shared later.
                </p>
              )}
              <ul className="status-list">
                <li className="ok">Saved on this laptop ({session.files.length} files)</li>
                <li className={session.backup.status === "saved" ? "ok" : "warn"}>{BACKUP_LABELS[session.backup.status]}</li>
                {session.video && (
                  <li className={VIDEO_STATUS[session.video.status].cls} title={session.video.error}>
                    {VIDEO_STATUS[session.video.status].text}
                  </li>
                )}
                <li className={UPLOAD_STATUS[session.upload.status].cls} title={session.upload.lastError}>
                  {session.video?.status === "making" && session.upload.status === "waiting"
                    ? "Uploads to Google Drive once the video is ready"
                    : UPLOAD_STATUS[session.upload.status].text}
                </li>
              </ul>
            </section>
          )}

          {!locked && templates.length > 1 && (
            <section className="panel-section">
              <h2 className="panel-title">Choose a template</h2>
              <div className="template-choices" role="radiogroup" aria-label="Template">
                {templates.map((t) => (
                  <button
                    key={t.id}
                    role="radio"
                    aria-checked={t.id === template.id}
                    className={`template-choice ${t.id === template.id ? "selected" : ""}`}
                    onClick={() => onTemplateChange(t.id)}
                  >
                    <TemplatePreview template={t} photos={photos} adjusts={adjusts} />
                    <span>{t.name}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {!locked && (
            <section className="panel-section">
              <h2 className="panel-title">Adjust photos</h2>
              <p className="panel-hint">Drag a photo to move it. Pinch or use the slider to zoom.</p>
              <div className="thumbs">
                {thumbnails.map((src, i) => (
                  <button
                    key={i}
                    className={`thumb ${i === selected ? "selected" : ""}`}
                    onClick={() => onSelect(i)}
                    aria-label={`Select photo ${i + 1}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- local data URL */}
                    <img src={src} alt="" />
                    <span>{i + 1}</span>
                  </button>
                ))}
              </div>

              <label className="field">
                <span className="field-label">
                  Zoom <output>{Math.round(current.zoom * 100)}%</output>
                </span>
                <input
                  type="range"
                  min={BOOTH_CONFIG.minZoom * 100}
                  max={BOOTH_CONFIG.maxZoom * 100}
                  value={Math.round(current.zoom * 100)}
                  onChange={(e) => update(selected, (a) => ({ ...a, zoom: Number(e.target.value) / 100 }))}
                />
              </label>

              <div className="row">
                <button className="btn btn-ghost" onClick={() => update(selected, () => DEFAULT_ADJUST)}>
                  Reset photo {selected + 1}
                </button>
                <button className="btn btn-ghost" onClick={() => onRetake(selected)}>
                  Retake photo {selected + 1}
                </button>
              </div>
            </section>
          )}

          <section className="panel-section">
            <h2 className="panel-title">Print settings</h2>
            <fieldset className="field">
              <legend className="field-label">Paper</legend>
              {PAPER_MODES.map((m) => (
                <label key={m.id} className={`radio ${paper === m.id ? "checked" : ""}`}>
                  <input
                    type="radio"
                    name="paper"
                    checked={paper === m.id}
                    onChange={() => {
                      setPaper(m.id);
                      rememberPaper(m.id);
                    }}
                  />
                  <span>
                    <strong>{m.label(template)}</strong>
                    <small>{m.hint}</small>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="row">
              <button className="btn btn-link" onClick={handleDownload} disabled={busy !== null}>
                {busy === "download" ? "Preparing…" : "Download PNG"}
              </button>
              <button className="btn btn-link" onClick={handleDownloadGif} disabled={busy !== null}>
                {busy === "gif" ? "Making GIF…" : "Download GIF"}
              </button>
              {videoBlob && (
                <button className="btn btn-link" onClick={handleDownloadVideo} disabled={busy !== null}>
                  Download video
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Always visible, so the main action never scrolls out of view. */}
        <div className="panel-footer">
          <span className="field-label">
            Copies <span>max {BOOTH_CONFIG.maxCopies}</span>
          </span>
          <div className="print-row">
            <div className="stepper">
              <button
                className="btn btn-ghost"
                onClick={() => setCopies((c) => Math.max(1, c - 1))}
                disabled={copies <= 1}
                aria-label="Fewer copies"
              >
                −
              </button>
              <output className="stepper-value" aria-label="Copies">
                {copies}
              </output>
              <button
                className="btn btn-ghost"
                onClick={() => setCopies((c) => Math.min(BOOTH_CONFIG.maxCopies, c + 1))}
                disabled={copies >= BOOTH_CONFIG.maxCopies}
                aria-label="More copies"
              >
                +
              </button>
            </div>
            <button className="btn btn-primary btn-lg print-button" onClick={handlePrint} disabled={busy !== null}>
              {busy === "finish"
                ? "Saving…"
                : busy === "print"
                  ? "Opening…"
                  : locked
                    ? `Print ${copies} more`
                    : "Finish & print"}
            </button>
          </div>
          {!locked && <p className="panel-hint">After this, the photos can&apos;t be changed.</p>}
          {error && <p className="panel-error">{error}</p>}
          {printed && <p className="panel-note">Print dialog closed. Ready for the next guest?</p>}
          <button className={`btn btn-block ${printed ? "btn-primary" : "btn-ghost"}`} onClick={onStartOver}>
            New session
          </button>
        </div>
      </aside>
    </div>
  );
}
