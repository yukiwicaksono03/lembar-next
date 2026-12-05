/**
 * Pemetaan halaman <-> lembar.
 *  - spread: dua halaman terlihat. Lembar 0 = sampul depan; lembar j (j >= 1)
 *    memuat halaman 2j-2 (depan) dan 2j-1 (belakang).
 *  - single: satu halaman terlihat (layar sempit). Lembar j memuat halaman j-1
 *    di sisi depan; sisi belakang polos.
 * `s` = jumlah lembar yang sudah dibalik ke kiri.
 */
export type Mode = "spread" | "single";

export const leafCount = (mode: Mode, pageCount: number) => (mode === "spread" ? 1 + pageCount / 2 : 1 + pageCount);

export function pageOf(mode: Mode, pageCount: number, leaf: number, face: 0 | 1): number {
  if (leaf === 0) return -1;
  if (mode === "spread") {
    const p = 2 * leaf - 2 + face;
    return p < pageCount ? p : -1;
  }
  return face === 0 ? leaf - 1 : -1;
}

export const sOfPage = (mode: Mode, p: number) => (p < 0 ? 0 : mode === "spread" ? Math.floor(p / 2) + 1 + (p % 2) : p + 1);

export function pageAtS(mode: Mode, pageCount: number, n: number, s: number): number {
  if (s <= 0) return -1;
  if (mode === "spread") return s < n ? 2 * s - 2 : 2 * s - 3;
  return Math.min(s, pageCount) - 1;
}

export function visiblePages(mode: Mode, n: number, s: number): number[] {
  const out: number[] = [];
  if (mode === "spread") {
    if (s >= 2) out.push(2 * s - 3);
    if (s >= 1 && s < n) out.push(2 * s - 2);
  } else if (s >= 1 && s < n) out.push(s - 1);
  return out;
}
