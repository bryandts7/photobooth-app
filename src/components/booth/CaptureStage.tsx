"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { BOOTH_CONFIG } from "@/config";
import type { StripTemplate } from "@/templates";
import type { Photo } from "@/lib/strip/render";
import { beep, shutter } from "@/lib/sound";

export interface CapturedShot {
  index: number;
  /** Full-resolution main photo, used for the print. */
  photo: Photo;
  /** Smaller frames for the GIF; frame 0 is the main photo. */
  burst: Photo[];
}

interface Props {
  stream: MediaStream;
  template: StripTemplate;
  /** Slot indexes to fill, in order. All slots for a new session, one for a retake. */
  slotIndexes: number[];
  autoStart: boolean;
  onComplete: (shots: CapturedShot[]) => void;
  onCancel?: () => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function grabFrame(source: HTMLVideoElement | HTMLCanvasElement, maxWidth = Infinity, mirror: boolean = BOOTH_CONFIG.mirrorPhotos): Photo {
  const sw = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const sh = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  const scale = Math.min(1, maxWidth / sw);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext("2d")!;
  if (mirror) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** The main photo plus the burst frames that follow it, for the GIF. */
async function captureBurst(video: HTMLVideoElement, alive: () => boolean) {
  const photo = grabFrame(video);
  // The main photo is already mirrored, so don't flip its copy again.
  const burst = [grabFrame(photo, BOOTH_CONFIG.burstMaxWidth, false)];
  for (let i = 1; i < BOOTH_CONFIG.burstFrames && alive(); i++) {
    await sleep(BOOTH_CONFIG.burstIntervalMs);
    burst.push(grabFrame(video, BOOTH_CONFIG.burstMaxWidth));
  }
  return { photo, burst };
}

export default function CaptureStage({
  stream,
  template,
  slotIndexes,
  autoStart,
  onComplete,
  onCancel,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const aliveRef = useRef(true);
  const runningRef = useRef(false);

  const [running, setRunning] = useState(false);
  const [shot, setShot] = useState(0);
  const [count, setCount] = useState<number | null>(null);
  const [flashKey, setFlashKey] = useState(0);
  const [review, setReview] = useState<string | null>(null);
  const [bursting, setBursting] = useState(false);
  const [videoAspect, setVideoAspect] = useState(16 / 9);

  const isRetake = slotIndexes.length === 1 && template.slots.length > 1;
  const slot = template.slots[slotIndexes[shot]] ?? template.slots[0];
  const slotAspect = slot.width / slot.height;

  useEffect(() => {
    const video = videoRef.current!;
    video.srcObject = stream;
    void video.play().catch(() => undefined);
  }, [stream]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const run = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);

    const shots: CapturedShot[] = [];
    for (let k = 0; k < slotIndexes.length; k++) {
      setShot(k);
      setReview(null);
      for (let n = BOOTH_CONFIG.countdownSeconds; n > 0; n--) {
        if (!aliveRef.current) return;
        setCount(n);
        beep(880);
        await sleep(1000);
      }
      if (!aliveRef.current) return;
      setCount(null);

      shutter();
      setFlashKey((f) => f + 1);
      setBursting(true);
      const { photo, burst } = await captureBurst(videoRef.current!, () => aliveRef.current);
      setBursting(false);
      if (!aliveRef.current) return;
      shots.push({ index: slotIndexes[k], photo, burst });
      setReview(photo.toDataURL("image/jpeg", 0.85));
      await sleep(BOOTH_CONFIG.reviewMs);
    }
    if (aliveRef.current) onComplete(shots);
  }, [slotIndexes, onComplete]);

  useEffect(() => {
    if (autoStart) void run();
  }, [autoStart, run]);

  // Space / Enter start the session so a USB button or presenter clicker works.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (runningRef.current) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        void run();
      } else if (e.key === "Escape" && onCancel) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run, onCancel]);

  return (
    <div className="capture">
      <div className="capture-area">
        <div className="camera-frame" style={{ "--video-ar": videoAspect } as CSSProperties}>
          <video
            ref={videoRef}
            className="camera-video"
            muted
            playsInline
            autoPlay
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (v.videoWidth && v.videoHeight) setVideoAspect(v.videoWidth / v.videoHeight);
            }}
          />
          {review && (
            // eslint-disable-next-line @next/next/no-img-element -- local data URL
            <img className="camera-review" src={review} alt={`Photo ${shot + 1}`} />
          )}
          <div className="camera-guide" style={{ aspectRatio: slotAspect }} />
          {count !== null && (
            <div key={`count-${count}`} className="countdown">
              {count}
            </div>
          )}
          {bursting && <div className="burst-banner">Keep moving!</div>}
          {flashKey > 0 && <div key={`flash-${flashKey}`} className="flash" />}
        </div>
      </div>

      <div className="capture-hud">
        {running ? (
          <div className="progress">
            {slotIndexes.map((slotIndex, k) => (
              <span key={slotIndex} className={`progress-dot ${k < shot || (k === shot && review) ? "done" : k === shot ? "active" : ""}`} />
            ))}
            <span className="progress-label">
              {isRetake ? `Retaking photo ${slotIndexes[0] + 1}` : `Photo ${shot + 1} of ${slotIndexes.length}`}
            </span>
          </div>
        ) : (
          <div className="idle">
            <h1 className="idle-title">{isRetake ? `Retake photo ${slotIndexes[0] + 1}` : BOOTH_CONFIG.eventName}</h1>
            <p className="idle-sub">
              {isRetake
                ? "Get ready for one more shot."
                : `${slotIndexes.length} photos · ${BOOTH_CONFIG.countdownSeconds}-second countdown before each`}
            </p>
            <div className="idle-actions">
              <button className="btn btn-primary btn-xl" onClick={() => void run()} autoFocus>
                {isRetake ? "Take photo" : "Start"}
              </button>
              {onCancel && (
                <button className="btn btn-ghost" onClick={onCancel}>
                  Cancel
                </button>
              )}
            </div>
            <p className="idle-hint">or press Space</p>
          </div>
        )}
      </div>
      {!running && !isRetake && (
        <Link className="settings-link" href="/admin">
          Booth settings
        </Link>
      )}
    </div>
  );
}
