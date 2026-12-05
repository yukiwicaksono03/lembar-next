/* Service worker Lembar: buku bisa dibuka dan ditulisi tanpa jaringan.
 * Catatan tersimpan di localStorage, jadi yang perlu tersedia offline hanya
 * aplikasinya: halaman "/", berkas /_next/static, font, dan ikon.
 *
 *  - Navigasi (HTML): jaringan dulu supaya versi baru langsung terpakai, tetapi
 *    jaringan yang menggantung tidak boleh menahan buku: setelah NET_TIMEOUT
 *    dipakai salinan di cache.
 *  - /_next/static/*: berkas ber-hash yang tidak pernah berubah, jadi cache dulu.
 *  - Gambar dan manifest: pakai cache, perbarui di latar.
 *  - Halaman mengirim daftar berkas yang dipakainya (lib/pwa.ts); berkas itu
 *    disimpan, dan berkas build lama yang tidak ada di daftar dibuang.
 */
const CACHE = "lembar-v1";
const SHELL = "/";
const NET_TIMEOUT = 3500;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.add(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("lembar-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") event.respondWith(navigate(event));
  else if (url.pathname.startsWith("/_next/static/")) event.respondWith(cacheFirst(req));
  else if (req.destination === "image" || req.destination === "manifest") event.respondWith(staleWhileRevalidate(event));
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data && data.type === "cache-urls" && Array.isArray(data.urls)) event.waitUntil(storeAssets(data.urls));
});

async function navigate(event) {
  const req = event.request;
  const cache = await caches.open(CACHE);
  const isShell = new URL(req.url).pathname === SHELL;
  const net = fetch(req).then((res) => {
    if (isShell && res.ok) cache.put(SHELL, res.clone());
    return res;
  });
  const cached = await cache.match(SHELL);
  if (!cached) return net; // belum ada salinan: tidak ada pilihan selain menunggu jaringan
  // Jaringan tetap dibiarkan selesai di latar supaya salinan diperbarui.
  event.waitUntil(net.catch(() => {}));
  const late = new Promise((resolve) => setTimeout(() => resolve(cached), NET_TIMEOUT));
  return Promise.race([net, late]).catch(() => cached);
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(event) {
  const req = event.request;
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  const net = fetch(req).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  });
  if (!hit) return net;
  event.waitUntil(net.catch(() => {}));
  return hit;
}

/** Simpan berkas build yang dipakai halaman, lalu buang berkas build lama yang tidak lagi dipakai. */
async function storeAssets(urls) {
  const cache = await caches.open(CACHE);
  const want = new Set();
  for (const u of urls) {
    try {
      const url = new URL(u, self.location.origin);
      if (url.origin === self.location.origin && url.pathname.startsWith("/_next/static/")) want.add(url.href);
    } catch {
      /* abaikan URL yang rusak */
    }
  }
  if (!want.size) return;
  await Promise.all(
    Array.from(want, async (href) => {
      if (await cache.match(href)) return;
      try {
        const res = await fetch(href);
        if (res.ok) await cache.put(href, res);
      } catch {
        /* offline atau gagal: akan dicoba lagi pada kunjungan berikutnya */
      }
    }),
  );
  for (const req of await cache.keys()) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/_next/static/") && !want.has(url.href)) await cache.delete(req);
  }
}
