"use client";

import dynamic from "next/dynamic";

// Reads the browser's database and folder handles, so skip server prerendering.
const Admin = dynamic(() => import("./Admin"), {
  ssr: false,
  loading: () => <div className="center-message">Loading…</div>,
});

export default function AdminLoader() {
  return <Admin />;
}
