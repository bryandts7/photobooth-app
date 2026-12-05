import type { Metadata, Viewport } from "next";
// Template fonts, bundled locally so the booth works offline.
import "@fontsource/cinzel/600.css";
import "@fontsource/cinzel/700.css";
import "@fontsource/mountains-of-christmas/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Unshakable Army Photobooth",
  description: "Christmas 2026 photo booth",
};

export const viewport: Viewport = {
  themeColor: "#12100f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
