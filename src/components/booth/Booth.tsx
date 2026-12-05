"use client";

import { useCallback, useEffect, useState } from "react";
import { getTemplate, TEMPLATES, type StripTemplate } from "@/templates";
import { useCamera } from "@/lib/camera/useCamera";
import { DEFAULT_ADJUST, type PhotoAdjust } from "@/lib/strip/fit";
import { loadTemplateAssets, type Photo } from "@/lib/strip/render";
import CaptureStage, { type CapturedShot } from "./CaptureStage";
import type { VideoClip } from "@/lib/capture/clip";
import EditStage from "./EditStage";
import { startUploader } from "@/lib/drive/uploader";

type Stage =
  | { kind: "capture"; slotIndexes: number[]; autoStart: boolean }
  | { kind: "edit" };

const allSlots = (t: StripTemplate) => t.slots.map((_, i) => i);
const emptyPhotos = (t: StripTemplate) => t.slots.map(() => null);
const defaultAdjusts = (t: StripTemplate) => t.slots.map(() => DEFAULT_ADJUST);

export default function Booth() {
  const camera = useCamera();
  const [templateId, setTemplateId] = useState(TEMPLATES[0].id);
  const template = getTemplate(templateId);
  // Guests choose among templates that fit the photos they took.
  const choices = TEMPLATES.filter((t) => t.slots.length === template.slots.length);

  // Ask Chrome not to clear saved sessions when disk space runs low.
  useEffect(() => {
    void navigator.storage?.persist?.().catch(() => undefined);
  }, []);

  // Upload finished sessions to Google Drive in the background, with retries.
  useEffect(() => startUploader(), []);

  const [assets, setAssets] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    let cancelled = false;
    Promise.all(TEMPLATES.map(loadTemplateAssets)).then(
      () => !cancelled && setAssets("ready"),
      (err) => {
        console.error(err);
        if (!cancelled) setAssets("error");
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const [photos, setPhotos] = useState<(Photo | null)[]>(() => emptyPhotos(template));
  const [clips, setClips] = useState<(VideoClip | null)[]>(() => emptyPhotos(template));
  const [adjusts, setAdjusts] = useState<PhotoAdjust[]>(() => defaultAdjusts(template));
  const [selected, setSelected] = useState(0);
  const [stage, setStage] = useState<Stage>({ kind: "capture", slotIndexes: allSlots(template), autoStart: false });

  const startOver = useCallback(() => {
    const first = TEMPLATES[0];
    setTemplateId(first.id);
    setPhotos(emptyPhotos(first));
    setClips(emptyPhotos(first));
    setAdjusts(defaultAdjusts(first));
    setSelected(0);
    setStage({ kind: "capture", slotIndexes: allSlots(first), autoStart: false });
  }, []);

  const onCaptured = useCallback((shots: CapturedShot[]) => {
    setPhotos((prev) => {
      const next = [...prev];
      for (const s of shots) next[s.index] = s.photo;
      return next;
    });
    setClips((prev) => {
      const next = [...prev];
      for (const s of shots) next[s.index] = s.clip;
      return next;
    });
    setAdjusts((prev) => {
      const next = [...prev];
      for (const s of shots) next[s.index] = DEFAULT_ADJUST;
      return next;
    });
    setSelected(shots[0]?.index ?? 0);
    setStage({ kind: "edit" });
  }, []);

  const backToEdit = useCallback(() => setStage({ kind: "edit" }), []);

  if (assets === "error") {
    return <div className="center-message">Could not load the template artwork. Check the files in public/templates/.</div>;
  }
  if (camera.status === "pending" || assets === "loading") {
    return <div className="center-message">Starting camera…</div>;
  }
  if (camera.status === "error") {
    return (
      <div className="center-message">
        <p>{camera.message}</p>
        <button className="btn btn-primary" onClick={camera.retry}>
          Try again
        </button>
      </div>
    );
  }

  if (stage.kind === "capture") {
    return (
      <CaptureStage
        key={stage.slotIndexes.join(",")}
        stream={camera.stream}
        template={template}
        slotIndexes={stage.slotIndexes}
        autoStart={stage.autoStart}
        onComplete={onCaptured}
        onCancel={photos.some(Boolean) ? backToEdit : undefined}
      />
    );
  }

  return (
    <EditStage
      template={template}
      templates={choices}
      onTemplateChange={setTemplateId}
      photos={photos as Photo[]}
      clips={clips as VideoClip[]}
      adjusts={adjusts}
      setAdjusts={setAdjusts}
      selected={selected}
      onSelect={setSelected}
      onRetake={(i) => setStage({ kind: "capture", slotIndexes: [i], autoStart: true })}
      onStartOver={startOver}
    />
  );
}
