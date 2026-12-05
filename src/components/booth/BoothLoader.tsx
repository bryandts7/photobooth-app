"use client";

import dynamic from "next/dynamic";

// The booth is camera- and canvas-only, so skip server prerendering.
const Booth = dynamic(() => import("./Booth"), {
  ssr: false,
  loading: () => <div className="center-message">Loading…</div>,
});

export default function BoothLoader() {
  return <Booth />;
}
