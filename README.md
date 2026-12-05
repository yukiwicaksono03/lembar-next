# Lembar (Next.js)

Buku catatan 3D di browser. Dibuka lembar demi lembar dengan animasi balik halaman yang melengkung, ditulis dengan font tulisan tangan di atas kertas krem. Konsepnya seperti aplikasi Notes, tetapi berbentuk buku.

Layarnya hanya buku di atas latar polos: tidak ada meja, bilah, atau tombol mengambang. Semua tombol ada di **sampul depan**. Bisa dipasang sebagai aplikasi (PWA) dan dipakai offline.

Ini penulisan ulang dari versi HTML/JS murni (`../lembar`) ke Next.js 16, React 19, dan TypeScript.

## Menjalankan

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm run start
npm run typecheck
```

## Cara pakai

| Aksi | Cara |
| --- | --- |
| Membuka buku | Klik atau ketuk sampul |
| Membalik halaman | Klik tepi kertas, seret pojok kertas, geser jari, gulir horizontal di trackpad, `PageUp` / `PageDown` |
| Menulis | Klik halaman lalu ketik. Tulisan yang melewati batas halaman lanjut sendiri ke halaman berikutnya |
| Kembali ke halaman sebelumnya saat menulis | `←` atau `Backspace` di awal halaman |
| Kembali ke sampul (tempat tombol) | `Home` (setelah lepas fokus dengan `Esc`), atau balik halaman ke depan |
| Mengganti gaya | Tombol **Gaya** di sampul: font tulisan tangan, ukuran, warna tinta, jenis kertas, warna sampul |
| Lompat halaman | Tombol **Daftar** di sampul |
| Suara balik halaman | Tombol **Suara** di sampul |
| Lembar baru | Tombol **Lembar baru** di sampul |
| Cadangan, sobek lembar, mulai kosong | Tombol **Menu** di sampul |

Di layar sempit (ponsel) buku tampil satu halaman per layar. Data disimpan di `localStorage` (kunci `lembar.v1`).

## Aplikasi (PWA)

- **Pasang:** Chrome, Edge, dan Brave menawarkan "Pasang aplikasi" di bilah alamat. Di iOS Safari: Bagikan, lalu "Tambah ke Layar Utama".
- **Offline:** setelah dibuka sekali secara online, buku bisa dibuka dan ditulisi tanpa jaringan. Catatan memang disimpan di perangkat. Service worker hanya menyimpan aplikasinya (halaman, JS, CSS, dan semua font).
- **Hanya di produksi.** Service worker didaftarkan oleh `lib/pwa.ts` hanya saat `NODE_ENV=production`; di `next dev` service worker lama malah disingkirkan supaya tidak menyajikan kode basi. Uji dengan `npm run build && npm run start`.
- **Memperbarui:** HTML selalu diambil dari jaringan lebih dulu (cadangan di cache hanya dipakai kalau jaringan gagal atau lebih dari 3,5 detik), jadi versi baru langsung terpakai. Berkas build lama dibuang dari cache otomatis.
- **Ikon:** `public/icons/` (192, 512, dan maskable 512) dan `app/apple-icon.png` (180). Semuanya dibuat dari gambar buku di `app/icon.svg`.

## Struktur

```
app/
  layout.tsx, page.tsx, globals.css, icon.svg, apple-icon.png
  manifest.ts           manifest PWA
public/
  sw.js                 service worker (cache offline)
  icons/                ikon PWA
components/
  LembarClient.tsx      pembungkus client (dynamic import, ssr: false)
  LembarApp.tsx         state aplikasi, ukuran layar, aksi menu
  book/
    Book.tsx            merangkai React dengan mesin buku
    Faces.tsx           lembar, halaman, sampul, tumpukan kertas
    CoverTools.tsx      tombol-tombol buku di sampul depan (lewat context)
    book.css            gaya 3D dan tombol sampul
  chrome/               panel gaya, daftar halaman, menu, dialog
lib/
  engine.ts             mesin 3D: sudut lembar, animasi, seret, kamera, lengkung kertas
  editing.ts            penyuntingan teks lintas halaman
  pagination.ts         aliran teks antarhalaman (fungsi murni)
  store.ts              dokumen + penyimpanan (useSyncExternalStore)
  layout.ts             pemetaan halaman <-> lembar
  typography.ts         ukuran font dan garis dasar agar tulisan duduk di garis kertas
  options.ts, fonts.ts  pilihan gaya dan font (next/font/local)
  audio.ts              suara balik halaman (Web Audio)
  pwa.ts                mendaftarkan service worker dan menyerahkan daftar berkas untuk di-cache
fonts/                  font tulisan tangan + Plus Jakarta Sans (SIL OFL)
```

## Keputusan desain

- **Animasi di luar React.** Mesin (`lib/engine.ts`) menulis gaya inline pada node hasil render React tiap frame. Render ulang React per frame tidak akan mencapai 60 fps.
- **Textarea tidak dikontrol.** Kursor, IME, dan undo bawaan browser tetap utuh, dan mengetik tidak merender ulang buku. Perubahan terprogram (teks meluap ke halaman berikutnya) ditulis ke `.value` setelah `flushSync` memastikan lembar baru sudah ada di DOM.
- **Dokumen di luar React.** `NotebookStore` memegang halaman dan pengaturan. React hanya berlangganan pengaturan dan jumlah halaman, bukan teks.
- **Hanya dirender di browser.** Buku membaca `localStorage`, ukuran layar, dan font, jadi `LembarApp` dimuat dengan `dynamic(..., { ssr: false })`.
- **Tombol hidup di sampul, bukan di luar buku.** Sampul dirender sekali di dalam pohon 3D, jadi keadaan tombol (suara, panel terbuka) dikirim lewat `CoverToolsContext`, bukan lewat props `Leaf` yang di-memo. Tombol diberi `inert` saat sampul sudah terbuka supaya tidak bisa difokus dari balik halaman. Panel dan dialog tetap berada di luar buku, di atasnya.
- **Latar polos.** Warna latar satu nilai (`--bg` di `globals.css`, dan `THEME_COLOR` di `lib/constants.ts` untuk bilah status dan layar pembuka PWA). Ganti keduanya bersamaan.
- **Service worker ditulis tangan** (`public/sw.js`), tanpa pustaka. Halaman, setelah buku siap, mengirim daftar berkas `/_next/static/` yang dipakainya, termasuk semua `@font-face` (font yang belum pernah dipilih pun ikut), karena nama berkas ber-hash dan tidak diketahui service worker sebelumnya.
- **Panggung berukuran tetap** (1040x780 satuan desain) lalu diskalakan, sehingga teks mengalir sama di semua layar.
- **Zona tarik pojok kertas di lapisan overlay datar** dengan transformasi kamera yang sama. Di dalam konteks 3D, halaman yang terangkat saat hover akan menutupi zona dan seretan tidak mulai.
- **Pita bersarang saat terbang** (tumpang tindih 4px) agar halaman bisa melengkung tanpa retakan. Sampul tetap kaku.
- **CSS biasa**, bukan Tailwind: aturan 3D (`preserve-3d`, `backface-visibility`, pita bersarang) lebih mudah dirawat sebagai stylesheet tersendiri.
- `allowedDevOrigins` di `next.config.ts` mengizinkan dev server dibuka lewat `127.0.0.1` atau IP LAN (mis. dari HP).
