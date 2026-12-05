import * as f from "./fonts";

export const FONT_KEYS = ["caveat", "kalam", "nanum", "apple", "reenie", "patrick", "shadows"] as const;
export type FontKey = (typeof FONT_KEYS)[number];

export interface FontOption {
  name: string;
  /** Nilai `font-family` hasil next/font (nama hash + fallback). */
  family: string;
  /** Ukuran dasar (satuan desain) agar pas dengan garis kertas. */
  fs: number;
  /** Pengali ukuran untuk judul sampul dan nama pemilik. */
  tk: number;
}

export const FONTS: Record<FontKey, FontOption> = {
  caveat: { name: "Caveat", family: f.caveat.style.fontFamily, fs: 33, tk: 1 },
  kalam: { name: "Kalam", family: f.kalam.style.fontFamily, fs: 24, tk: 0.78 },
  nanum: { name: "Nanum Pen", family: f.nanum.style.fontFamily, fs: 35, tk: 1.12 },
  apple: { name: "Homemade Apple", family: f.apple.style.fontFamily, fs: 19, tk: 0.56 },
  reenie: { name: "Reenie Beanie", family: f.reenie.style.fontFamily, fs: 38, tk: 1.18 },
  patrick: { name: "Patrick Hand", family: f.patrick.style.fontFamily, fs: 26, tk: 0.86 },
  shadows: { name: "Shadows Into Light", family: f.shadows.style.fontFamily, fs: 29, tk: 0.92 },
};

export const SIZE_KEYS = ["s", "m", "l"] as const;
export type SizeKey = (typeof SIZE_KEYS)[number];
export const SIZES: Record<SizeKey, { label: string; k: number }> = {
  s: { label: "Kecil", k: 0.88 },
  m: { label: "Sedang", k: 1 },
  l: { label: "Besar", k: 1.16 },
};

export const INK_KEYS = ["biru", "hitam", "sepia", "marun", "hijau", "ungu"] as const;
export type InkKey = (typeof INK_KEYS)[number];
export const INKS: Record<InkKey, { name: string; c: string }> = {
  biru: { name: "Biru tinta", c: "#233b86" },
  hitam: { name: "Hitam", c: "#2a2520" },
  sepia: { name: "Sepia", c: "#5b3a22" },
  marun: { name: "Merah marun", c: "#8c2233" },
  hijau: { name: "Hijau tua", c: "#1f5b46" },
  ungu: { name: "Ungu", c: "#55358a" },
};

export const COVER_KEYS = ["kulit", "hutan", "malam", "marun", "arang"] as const;
export type CoverKey = (typeof COVER_KEYS)[number];
export const COVERS: Record<CoverKey, { name: string; c: string; d: string }> = {
  kulit: { name: "Cokelat kulit", c: "#6a3d26", d: "#3f2214" },
  hutan: { name: "Hijau botol", c: "#2d5744", d: "#183328" },
  malam: { name: "Biru malam", c: "#27385f", d: "#141f38" },
  marun: { name: "Marun", c: "#6c2433", d: "#3d121c" },
  arang: { name: "Arang", c: "#3a3835", d: "#1c1b19" },
};

export const PAPER_KEYS = ["lines", "grid", "dots", "blank"] as const;
export type PaperKey = (typeof PAPER_KEYS)[number];
export const PAPERS: Record<PaperKey, string> = { lines: "Garis", grid: "Kotak", dots: "Titik", blank: "Polos" };
