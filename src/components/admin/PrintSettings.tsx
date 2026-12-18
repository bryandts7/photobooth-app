"use client";

import { useEffect, useState } from "react";
import {
  getCalibration,
  isCalibrated,
  MAX_CUT_MM,
  NO_CALIBRATION,
  PAGE_FORMATS,
  setCalibration,
  SIDES,
  type Calibration,
  type PageFormat,
} from "@/lib/print/calibration";
import { printCalibrationPage, rememberedPaper } from "@/lib/print/printStrip";

const LABELS: Record<(typeof SIDES)[number], string> = { top: "Top", right: "Right", bottom: "Bottom", left: "Left" };

/** Borderless calibration: measure how much the printer crops, then compensate. Kept per page size. */
export default function PrintSettings() {
  // Start on the page size this laptop last printed with.
  const [format, setFormat] = useState<PageFormat>(() => (rememberedPaper() === "single" ? "strip" : "sheet"));
  const [values, setValues] = useState<Calibration>(NO_CALIBRATION);
  const [saved, setSaved] = useState<Calibration>(NO_CALIBRATION);
  const [message, setMessage] = useState<string | null>(null);
  const info = PAGE_FORMATS.find((f) => f.id === format)!;

  useEffect(() => {
    let cancelled = false;
    void getCalibration(format).then((c) => {
      if (cancelled) return;
      setValues(c);
      setSaved(c);
    });
    return () => {
      cancelled = true;
    };
  }, [format]);

  const changed = SIDES.some((s) => values[s] !== saved[s]);

  const save = async (next: Calibration) => {
    await setCalibration(format, next);
    setValues(next);
    setSaved(next);
    setMessage(isCalibrated(next) ? `Saved. ${info.label} prints on this laptop are now adjusted.` : "Calibration cleared.");
  };

  const update = (side: (typeof SIDES)[number], raw: string) => {
    const mm = Math.min(MAX_CUT_MM, Math.max(0, Number(raw) || 0));
    setValues((v) => ({ ...v, [side]: mm }));
    setMessage(null);
  };

  return (
    <section className="admin-card">
      <h2 className="panel-title">Printer (borderless)</h2>
      <p className="panel-hint">
        Borderless printing enlarges the page slightly, so the printer cuts a few millimetres off the edges. Measure
        it once per laptop and printer, and the booth shrinks and moves prints to make up for it.
      </p>

      <fieldset className="field">
        <legend className="field-label">Page size you print with</legend>
        <div className="row">
          {PAGE_FORMATS.map((f) => (
            <label key={f.id} className={`radio ${format === f.id ? "checked" : ""}`}>
              <input
                type="radio"
                name="calibration-format"
                checked={format === f.id}
                onChange={() => {
                  setFormat(f.id);
                  setMessage(null);
                }}
              />
              <span>
                <strong>{f.label}</strong>
                <small>For {f.usedBy}.</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <ol className="steps">
        <li>
          Press <strong>Print calibration page</strong> and print it exactly like the strips: same paper, borderless
          on, <strong>Margins: None</strong>, scale default.
        </li>
        <li>On each edge, find the first black block that printed completely. Its number is the millimetres cut.</li>
        <li>Enter the four numbers below and save. Then print a test strip to check.</li>
      </ol>
      <div className="row">
        <button className="btn" onClick={() => void printCalibrationPage(format)}>
          Print calibration page ({info.label})
        </button>
      </div>

      <div className="calibration-grid">
        {SIDES.map((side) => (
          <label key={side} className="field">
            <span className="field-label">{LABELS[side]} cut (mm)</span>
            <input
              className="text-input"
              type="number"
              inputMode="decimal"
              min={0}
              max={MAX_CUT_MM}
              step={0.5}
              value={values[side]}
              onChange={(e) => update(side, e.target.value)}
            />
          </label>
        ))}
      </div>

      <div className="row">
        <button className="btn btn-primary" disabled={!changed} onClick={() => void save(values)}>
          Save calibration
        </button>
        {isCalibrated(saved) && (
          <button className="btn btn-ghost" onClick={() => void save(NO_CALIBRATION)}>
            Clear
          </button>
        )}
      </div>
      <p className="panel-hint">
        Each page size and each laptop keeps its own numbers. Use Margins: None when printing: the calibration
        already handles the edges, and extra margins only make the strip smaller.
      </p>
      {message && <p className="panel-note">{message}</p>}
    </section>
  );
}
