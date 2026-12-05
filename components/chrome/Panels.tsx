"use client";

import { useEffect, useRef } from "react";

interface TocProps {
  title: string;
  pages: string[];
  family: string;
  visible: Set<number>;
  coverActive: boolean;
  onCover: () => void;
  onPage: (p: number) => void;
}

export function TocPanel({ title, pages, family, visible, coverActive, onCover, onPage }: TocProps) {
  return (
    <section className="panel panel-toc" id="panelToc" role="dialog" aria-label="Daftar halaman">
      <h2>Daftar halaman</h2>
      <ol className="toc" id="tocList">
        <li>
          <button type="button" aria-current={coverActive ? "true" : undefined} onClick={onCover}>
            <span className="no">Sampul</span>
            <span className="pv" style={{ fontFamily: `${family}, cursive` }}>
              {title || "Tanpa judul"}
            </span>
          </button>
        </li>
        {pages.map((text, p) => {
          const line = (text.split("\n").map((x) => x.trim()).find(Boolean) ?? "").slice(0, 44);
          return (
            <li key={p}>
              <button type="button" aria-current={visible.has(p) ? "true" : undefined} onClick={() => onPage(p)}>
                <span className="no">{p + 1}</span>
                <span className={line ? "pv" : "pv empty"} style={line ? { fontFamily: `${family}, cursive` } : undefined}>
                  {line || "Kosong"}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

interface MenuProps {
  tearDisabled: boolean;
  onDownload: () => void;
  onCopy: () => void;
  onRestore: (file: File) => void;
  onTear: () => void;
  onReset: () => void;
}

export function MenuPanel({ tearDisabled, onDownload, onCopy, onRestore, onTear, onReset }: MenuProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <section className="panel panel-menu" id="panelMenu" role="dialog" aria-label="Menu buku">
      <button className="mi" id="miDownload" type="button" onClick={onDownload}>
        Unduh cadangan (.json)
      </button>
      <button className="mi" id="miCopy" type="button" onClick={onCopy}>
        Salin cadangan ke clipboard
      </button>
      <button className="mi" id="miRestore" type="button" onClick={() => fileRef.current?.click()}>
        Pulihkan dari file cadangan
      </button>
      <input
        ref={fileRef}
        type="file"
        id="fileRestore"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onRestore(f);
        }}
      />
      <hr />
      <button className="mi danger" id="miTear" type="button" disabled={tearDisabled} onClick={onTear}>
        Sobek lembar ini
      </button>
      <button className="mi danger" id="miReset" type="button" onClick={onReset}>
        Mulai buku kosong
      </button>
    </section>
  );
}

export interface ModalState {
  title: string;
  body: string;
  yes: string;
  danger: boolean;
}

export function ConfirmModal({ modal, onAnswer }: { modal: ModalState; onAnswer: (v: boolean) => void }) {
  const yesRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    yesRef.current?.focus();
  }, []);
  return (
    <div
      className="modal"
      id="modal"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onAnswer(false);
      }}
    >
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="modalTitle" aria-describedby="modalBody">
        <h3 id="modalTitle">{modal.title}</h3>
        <p id="modalBody">{modal.body}</p>
        <div className="actions">
          <button className="btn" id="modalNo" type="button" onClick={() => onAnswer(false)}>
            Batal
          </button>
          <button ref={yesRef} className={modal.danger ? "btn primary danger" : "btn primary"} id="modalYes" type="button" onClick={() => onAnswer(true)}>
            {modal.yes}
          </button>
        </div>
      </div>
    </div>
  );
}
