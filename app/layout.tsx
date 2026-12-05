import type { Metadata, Viewport } from "next";
import { THEME_COLOR } from "@/lib/constants";
import { jakarta } from "@/lib/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lembar Buku Catatan",
  description: "Buku catatan 3D yang dibuka lembar demi lembar, dengan tulisan tangan di atas kertas krem.",
  applicationName: "Lembar",
  appleWebApp: { capable: true, title: "Lembar", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: THEME_COLOR,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={jakarta.variable}>
      <body>{children}</body>
    </html>
  );
}
