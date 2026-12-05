/** Semua ukuran dalam "satuan desain". Panggung berukuran tetap lalu diskalakan oleh CSS. */
export const W = 480; // lebar satu halaman
export const H = 640; // tinggi satu halaman
export const TC = 6; // tebal papan sampul
export const PADL = 62;
export const PADR = 54;
export const PADT = 56;
export const PADB = 78;

export const STORAGE_KEY = "lembar.v1";
/** Warna latar polos di belakang buku, juga untuk bilah status dan layar pembuka PWA. Samakan dengan `--bg` di globals.css. */
export const THEME_COLOR = "#f1e7cf";
/** Lebih dari ini lembar sekaligus, lompat dengan jeda singkat alih-alih menganimasikan semuanya. */
export const MAX_FLURRY = 24;
/** Derajat lengkung maksimum di tepi bebas halaman saat dibalik. */
export const BEND_MAX = 34;
/** Jumlah pita saat satu halaman terbang. */
export const BEND_SEGS = 10;
