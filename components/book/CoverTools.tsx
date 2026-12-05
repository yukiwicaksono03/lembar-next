"use client";

import { createContext, useContext, useState, useSyncExternalStore } from "react";
import type { NotebookStore } from "@/lib/store";
import { IconDots, IconList, IconPen, IconPlus, IconVolumeOff, IconVolumeOn } from "../icons";

export type PanelId = "style" | "toc" | "menu";

export interface CoverToolsState {
  store: NotebookStore;
  /** Tombol hanya bisa dipakai selama sampul masih menutup. */
  active: boolean;
  panel: PanelId | null;
  sound: boolean;
  onPanel: (p: PanelId) => void;
  onSound: () => void;
  onAdd: () => void;
}

/**
 * Sampul ada di dalam pohon 3D yang dirender sekali oleh `Book`, jadi kondisi tombol
 * (suara, panel yang terbuka) dikirim lewat context, bukan lewat props `Leaf` yang di-memo.
 */
export const CoverToolsContext = createContext<CoverToolsState | null>(null);

function SaveStatus({ store }: { store: NotebookStore }) {
  const status = useSyncExternalStore(store.subscribeStatus, store.getStatus, store.getStatus);
  const text =
    status === "saving"
      ? "Menyimpan…"
      : status === "ok"
        ? "Tersimpan"
        : status === "fail"
          ? "Tidak bisa menyimpan di browser ini. Unduh cadangan."
          : "";
  const cls = status === "fail" ? "save-status warn" : status === "idle" ? "save-status" : "save-status show";
  return (
    <span className={cls} role="status">
      {text}
    </span>
  );
}

interface ToolProps {
  label: string;
  hint: string;
  pressed?: boolean;
  expanded?: boolean;
  off?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function Tool({ label, hint, pressed, expanded, off, onClick, children }: ToolProps) {
  return (
    <button
      type="button"
      className={off ? "tool off" : "tool"}
      aria-label={hint}
      aria-pressed={pressed}
      aria-expanded={expanded}
      title={hint}
      onClick={onClick}
    >
      <span className="tool-ic">{children}</span>
      <span className="tool-nm">{label}</span>
    </button>
  );
}

/** Semua tombol buku, dipasang di sampul depan. */
export function CoverTools() {
  const t = useContext(CoverToolsContext);
  const [coarse] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  if (!t) return null;
  const { store, active, panel, sound, onPanel, onSound, onAdd } = t;
  return (
    <>
      {/* `inert` melepas tombol dari fokus papan ketik dan pembaca layar saat sampul sudah terbuka (tersembunyi di balik halaman). */}
      <div className="cover-tools" inert={!active}>
        <nav className="tool-row" aria-label="Alat buku">
          <Tool label="Daftar" hint="Daftar halaman" expanded={panel === "toc"} onClick={() => onPanel("toc")}>
            <IconList />
          </Tool>
          <Tool label="Gaya" hint="Gaya tulisan dan kertas" expanded={panel === "style"} onClick={() => onPanel("style")}>
            <IconPen />
          </Tool>
          <Tool label="Suara" hint="Suara balik halaman" pressed={sound} off={!sound} onClick={onSound}>
            {sound ? <IconVolumeOn /> : <IconVolumeOff />}
          </Tool>
          <Tool label="Menu" hint="Menu buku" expanded={panel === "menu"} onClick={() => onPanel("menu")}>
            <IconDots />
          </Tool>
        </nav>
        <button className="tool-add" type="button" onClick={onAdd}>
          <IconPlus />
          <span>Lembar baru</span>
        </button>
        <p className="open-hint">{coarse ? "Ketuk" : "Klik"} sampul untuk membuka</p>
      </div>
      <SaveStatus store={store} />
    </>
  );
}
