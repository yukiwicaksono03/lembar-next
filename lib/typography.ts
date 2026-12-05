import type { CSSProperties } from "react";
import { H, PADB, PADL, PADR, PADT } from "./constants";
import { FONTS, SIZES, type FontKey, type SizeKey } from "./options";

export interface Typography {
  lh: number;
  fs: number;
  lines: number;
  base: number;
  ruleY: number;
  gridX: number;
}

export async function ensureFont(font: FontKey): Promise<void> {
  const f = FONTS[font];
  try {
    await Promise.race([
      document.fonts.load(`${f.fs}px ${f.family}`, "Hxg abc 123"),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch {
    /* pakai font cadangan */
  }
}

/** Posisi garis dasar tulisan di dalam satu baris, diukur langsung oleh mesin tata letak browser. */
function measureBaseline(family: string, fs: number, lh: number): number {
  const probe = document.createElement("div");
  probe.style.cssText = `position:fixed;left:-9999px;top:0;visibility:hidden;white-space:nowrap;font-family:${family},cursive;font-size:${fs}px;line-height:${lh}px`;
  probe.innerHTML = 'Hxg<span style="display:inline-block;width:0;height:0"></span>';
  document.body.appendChild(probe);
  const b = (probe.lastChild as HTMLElement).getBoundingClientRect().bottom - probe.getBoundingClientRect().top;
  probe.remove();
  return b;
}

export async function loadTypography(font: FontKey, size: SizeKey): Promise<Typography> {
  await ensureFont(font);
  const f = FONTS[font];
  const k = SIZES[size].k;
  const lh = Math.round(38 * k);
  const fs = Math.round(f.fs * k * 10) / 10;
  const lines = Math.floor((H - PADT - PADB) / lh);
  const base = measureBaseline(f.family, fs, lh);
  const gap = Math.max(3, Math.round(fs * 0.1));
  const lineTop = PADT + base + gap;
  return { lh, fs, lines, base, ruleY: (Math.round(lineTop) + 1) % lh, gridX: PADL % lh };
}

export function typographyVars(t: Typography): CSSProperties {
  return {
    "--lh": `${t.lh}px`,
    "--fs": `${t.fs}px`,
    "--lines": t.lines,
    "--ruley": `${t.ruleY}px`,
    "--gridx": `${t.gridX}px`,
    "--pl": `${PADL}px`,
    "--pr": `${PADR}px`,
    "--pt": `${PADT}px`,
  } as CSSProperties;
}
