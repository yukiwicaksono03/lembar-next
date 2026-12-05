"use client";

import {
  COVERS,
  COVER_KEYS,
  FONTS,
  FONT_KEYS,
  INKS,
  INK_KEYS,
  PAPERS,
  PAPER_KEYS,
  SIZES,
  SIZE_KEYS,
  type CoverKey,
  type FontKey,
  type InkKey,
  type PaperKey,
  type SizeKey,
} from "@/lib/options";
import type { Settings } from "@/lib/store";

interface Props {
  settings: Settings;
  onFont: (k: FontKey) => void;
  onSize: (k: SizeKey) => void;
  onInk: (k: InkKey) => void;
  onPaper: (k: PaperKey) => void;
  onCover: (k: CoverKey) => void;
}

export function StylePanel({ settings, onFont, onSize, onInk, onPaper, onCover }: Props) {
  return (
    <section className="panel" id="panelStyle" role="dialog" aria-label="Gaya tulisan dan kertas">
      <div className="group">
        <h2>Tulisan tangan</h2>
        <div className="fontgrid" id="optFont">
          {FONT_KEYS.map((k) => (
            <button key={k} type="button" className="chip" aria-pressed={settings.font === k} onClick={() => onFont(k)}>
              <span className="sample" style={{ fontFamily: `${FONTS[k].family}, cursive`, fontSize: Math.round(23 * Math.min(1.1, FONTS[k].tk + 0.12)) }}>
                Halo, apa kabar?
              </span>
              <span className="nm">{FONTS[k].name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="group">
        <h2>Ukuran tulisan</h2>
        <div className="seg" id="optSize" role="group" aria-label="Ukuran tulisan">
          {SIZE_KEYS.map((k) => (
            <button key={k} type="button" aria-pressed={settings.size === k} onClick={() => onSize(k)}>
              {SIZES[k].label}
            </button>
          ))}
        </div>
      </div>
      <div className="group">
        <h2>Warna tinta</h2>
        <div className="swatches" id="optInk" role="group" aria-label="Warna tinta">
          {INK_KEYS.map((k) => (
            <button key={k} type="button" className="sw" style={{ background: INKS[k].c }} title={INKS[k].name} aria-label={INKS[k].name} aria-pressed={settings.ink === k} onClick={() => onInk(k)} />
          ))}
        </div>
      </div>
      <div className="group">
        <h2>Jenis kertas</h2>
        <div className="papergrid" id="optPaper" role="group" aria-label="Jenis kertas">
          {PAPER_KEYS.map((k) => (
            <button key={k} type="button" className="pp" aria-pressed={settings.paper === k} onClick={() => onPaper(k)}>
              <i className={`p-${k}`} />
              <span>{PAPERS[k]}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="group">
        <h2>Warna sampul</h2>
        <div className="swatches" id="optCover" role="group" aria-label="Warna sampul">
          {COVER_KEYS.map((k) => (
            <button key={k} type="button" className="sw" style={{ background: COVERS[k].c }} title={COVERS[k].name} aria-label={COVERS[k].name} aria-pressed={settings.cover === k} onClick={() => onCover(k)} />
          ))}
        </div>
      </div>
    </section>
  );
}
