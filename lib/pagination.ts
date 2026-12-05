/**
 * Alur teks antarhalaman. Murni: tidak menyentuh DOM kecuali lewat `fits`
 * yang disuntikkan (diukur dengan <textarea> tersembunyi berukuran sama).
 */
export type Fits = (text: string) => boolean;

export interface Caret {
  page: number;
  pos: number;
}
export interface CascadeResult {
  pages: string[];
  changed: Set<number>;
  caret: Caret | null;
}

/** Panjang awalan terbesar yang muat; mundur ke batas kata bila memotong di tengah kata. */
export function fitCut(text: string, fits: Fits): number {
  let lo = 0;
  let hi = text.length; // lo muat, hi tidak muat
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (fits(text.slice(0, mid))) lo = mid;
    else hi = mid;
  }
  let cut = lo;
  if (cut < text.length && !/\s/.test(text[cut]) && !/\s/.test(text[cut - 1] ?? " ")) {
    let j = cut;
    while (j > 0 && !/\s/.test(text[j - 1])) j--;
    if (j > 0 && cut - j < 48) cut = j; // pindahkan seluruh kata
  }
  return cut;
}

/**
 * Halaman `p` sudah berisi teks baru yang mungkin meluap. Teks yang tidak muat
 * didorong ke awal halaman berikutnya (dan seterusnya). Halaman baru dibuat
 * berpasangan (satu lembar = dua halaman) bila perlu.
 */
export function cascade(source: string[], p: number, caretPos: number | null, fits: Fits): CascadeResult {
  const pages = source.slice();
  const changed = new Set<number>([p]);
  let caret: Caret | null = caretPos == null ? null : { page: p, pos: caretPos };
  let cur = p;
  let carry = pages[p];
  for (let guard = 0; guard < 600; guard++) {
    if (fits(carry)) {
      pages[cur] = carry;
      break;
    }
    const cut = fitCut(carry, fits);
    const tail = carry.slice(cut);
    const rest = tail.replace(/^[ \t]*(?:\r?\n)?/, "");
    const removed = tail.length - rest.length;
    pages[cur] = carry.slice(0, cut);
    if (caret && caret.page === cur && caret.pos > cut) {
      caret = { page: cur + 1, pos: Math.max(0, caret.pos - cut - removed) };
    }
    cur++;
    while (cur >= pages.length) pages.push("", "");
    changed.add(cur);
    const next = pages[cur];
    // pisahkan dengan baris baru supaya tulisan yang meluap tidak menempel pada isi lama
    carry = rest + (rest && next && !/\n$/.test(rest) ? "\n" : "") + next;
  }
  return { pages, changed, caret };
}

/** Rapikan semua halaman setelah ukuran atau font berubah. */
export function reflowAll(source: string[], fits: Fits): string[] {
  let pages = source.slice();
  for (let p = 0; p < pages.length; p++) {
    if (!fits(pages[p])) pages = cascade(pages, p, null, fits).pages;
  }
  if (pages.length % 2) pages.push("");
  return pages;
}

/** Pembuat `fits` dari <textarea> pengukur yang sudah terpasang dengan gaya halaman. */
export function makeFits(meas: HTMLTextAreaElement): Fits {
  return (text) => {
    meas.value = text;
    return meas.scrollHeight <= meas.clientHeight + 1;
  };
}
