/**
 * Sisi halaman untuk PWA: mendaftarkan service worker (`public/sw.js`) dan meminta
 * ia menyimpan semua berkas build yang dipakai buku supaya bisa dibuka tanpa jaringan.
 */

const SW_URL = "/sw.js";
const CACHE_PREFIX = "lembar-";

/** Pecah nilai `src` di aturan @font-face menjadi URL. */
function fontUrls(src: string, base: string): string[] {
  return Array.from(src.matchAll(/url\((["']?)(.*?)\1\)/g), (m) => new URL(m[2], base).href);
}

/**
 * Berkas `/_next/static/` yang dipakai halaman ini. Semua font ikut, termasuk yang belum
 * pernah dipilih: font tulisan tangan baru diunduh saat dipakai, padahal bisa jadi
 * pertama kali dipilih saat sedang offline.
 */
function usedAssets(): string[] {
  const urls = new Set<string>();
  for (const e of performance.getEntriesByType("resource")) urls.add(e.name);
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // stylesheet lintas-origin tidak bisa dibaca
    }
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSFontFaceRule) fontUrls(rule.style.getPropertyValue("src"), sheet.href ?? location.href).forEach((u) => urls.add(u));
    }
  }
  return Array.from(urls).filter((u) => new URL(u).pathname.startsWith("/_next/static/"));
}

/** Saat pengembangan, service worker lama dari `next start` di origin yang sama akan menyajikan kode basi: singkirkan. */
async function removeStaleWorker() {
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(regs.map((r) => r.unregister()));
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX)).map((k) => caches.delete(k)));
}

export async function setupOffline(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  try {
    if (process.env.NODE_ENV !== "production") {
      await removeStaleWorker();
      return;
    }
    await navigator.serviceWorker.register(SW_URL, { scope: "/", updateViaCache: "none" });
    const reg = await navigator.serviceWorker.ready;
    reg.active?.postMessage({ type: "cache-urls", urls: usedAssets() });
  } catch {
    // Tanpa service worker buku tetap berfungsi, hanya tidak bisa dibuka offline.
  }
}
