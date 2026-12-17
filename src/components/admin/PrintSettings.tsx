"use client";

import { useEffect, useState } from "react";
import { getCalibration, isCalibrated, MAX_CUT_MM, NO_CALIBRATION, setCalibration, SIDES, type Calibration } from "@/lib/print/calibration";
import { printCalibrationPage } from "@/lib/print/printStrip";

const LABELS: Record<(typeof SIDES)[number], string> = { top: "Top", right: "Right", bottom: "Bottom", left: "Left" };

/** Borderless 4×6 calibration: measure how much the printer crops, then compensate. */
export default function PrintSettings() {
  const [values, setValues] = useState<Calibration>(NO_CALIBRATION);
  const [saved, setSaved] = useState<Calibration>(NO_CALIBRATION);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void getCalibration().then((c) => {
      setValues(c);
      setSaved(c);
    });
  }, []);

  const changed = SIDES.some((s) => values[s] !== saved[s]);

  const save = async (next: Calibration) => {
    await setCalibration(next);
    setValues(next);
    setSaved(next);
    setMessage(isCalibrated(next) ? "Saved. 4×6 prints on this laptop are now adjusted." : "Calibration cleared.");
  };

  const update = (side: (typeof SIDES)[number], raw: string) => {
    const mm = Math.min(MAX_CUT_MM, Math.max(0, Number(raw) || 0));
    setValues((v) => ({ ...v, [side]: mm }));
    setMessage(null);
  };

  return (
    <section className="admin-card">
      <h2 className="panel-title">Printer (4×6 borderless)</h2>
      <p className="panel-hint">
        Borderless printing enlarges the page slightly, so the printer cuts a few millimetres off the edges. Measure
        it once per laptop and printer, and the booth shrinks and moves 4×6 prints to make up for it.
      </p>
      <ol className="steps">
        <li>
          Load 4×6 paper, then press <strong>Print calibration page</strong> and print it the same way as the strips
          (4×6, borderless on, margins none, scale default).
        </li>
        <li>On each edge, find the first black block that printed completely. Its number is the millimetres cut.</li>
        <li>Enter the four numbers below and save. Then print a test strip to check.</li>
      </ol>
      <div className="row">
        <button className="btn" onClick={() => void printCalibrationPage()}>
          Print calibration page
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
        Applies to the two 4×6 paper options only; 2×6 strip paper prints as is. Each laptop keeps its own numbers.
      </p>
      {message && <p className="panel-note">{message}</p>}
    </section>
  );
}
