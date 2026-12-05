"use client";

import { useCallback, useEffect, useState } from "react";
import { createFakeCameraStream } from "./fakeCamera";

export type CameraState =
  | { status: "pending" }
  | { status: "ready"; stream: MediaStream }
  | { status: "error"; message: string };

function describeError(err: unknown) {
  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError")
      return "Camera access was blocked. Allow camera access for this site in your browser, then try again.";
    if (err.name === "NotFoundError") return "No camera was found.";
    if (err.name === "NotReadableError") return "The camera is in use by another app (Zoom, FaceTime, …). Close it and try again.";
  }
  return err instanceof Error ? err.message : "Could not start the camera.";
}

/** Opens the built-in camera once and keeps the stream alive for the whole session. */
export function useCamera(): CameraState & { retry: () => void } {
  const [state, setState] = useState<CameraState>({ status: "pending" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;

    (async () => {
      try {
        if (new URLSearchParams(window.location.search).has("fakeCamera")) {
          stream = createFakeCameraStream();
        } else {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: "user" },
            audio: false,
          });
        }
        if (cancelled) stream.getTracks().forEach((t) => t.stop());
        else setState({ status: "ready", stream });
      } catch (err) {
        if (!cancelled) setState({ status: "error", message: describeError(err) });
      }
    })();

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: "pending" });
    setAttempt((a) => a + 1);
  }, []);

  return { ...state, retry };
}
