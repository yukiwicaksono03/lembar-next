"use client";

import dynamic from "next/dynamic";

// Buku bergantung pada localStorage, ukuran layar, dan animasi, jadi hanya dirender di browser.
const LembarApp = dynamic(() => import("./LembarApp"), {
  ssr: false,
  loading: () => <div className="app boot" aria-busy="true" />,
});

export default function LembarClient() {
  return <LembarApp />;
}
