"use client";

import { memo, useState, type CSSProperties } from "react";
import { H, TC, W } from "@/lib/constants";
import type { NotebookStore } from "@/lib/store";
import { CoverTools } from "./CoverTools";

/** Textarea halaman tidak dikontrol React: nilai awal diambil sekali, sisanya langsung di DOM. */
export const PaperFace = memo(function PaperFace({ side, p, store }: { side: "front" | "back"; p: number; store: NotebookStore }) {
  const [initial] = useState(() => (p >= 0 ? (store.pages[p] ?? "") : ""));
  return (
    <div className={`face ${side}`}>
      <div className="paper">
        <div className="rules" />
        {p >= 0 && (
          <>
            <textarea
              className="page-text"
              data-p={p}
              defaultValue={initial}
              spellCheck={false}
              tabIndex={-1}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="sentences"
              lang="id"
              aria-label={`Halaman ${p + 1}`}
            />
            <span className="pn">{p + 1}</span>
          </>
        )}
        <div className="gutter" />
        <div className="shade" />
        <div className="cast" />
      </div>
    </div>
  );
});

const titleFactor = (n: number) => (n > 22 ? 0.62 : n > 17 ? 0.74 : n > 12 ? 0.86 : 1);

export const CoverFront = memo(function CoverFront({ store }: { store: NotebookStore }) {
  const [init] = useState(() => ({ title: store.settings.title, since: store.settings.since }));
  return (
    <div className="face front cover-front">
      <div className="stitch" />
      <div className="label">
        <small>Buku catatan</small>
        <input
          className="cover-title"
          maxLength={26}
          spellCheck={false}
          autoComplete="off"
          placeholder="Judul buku"
          aria-label="Judul buku"
          defaultValue={init.title}
          style={{ "--tf": titleFactor(init.title.length) } as CSSProperties}
          onInput={(e) => {
            const el = e.currentTarget;
            store.setField("title", el.value);
            el.style.setProperty("--tf", String(titleFactor(el.value.length)));
          }}
        />
        <span className="since">{init.since}</span>
      </div>
      <CoverTools />
      <div className="deboss">LEMBAR</div>
      <div className="shade" />
    </div>
  );
});

export const Endpaper = memo(function Endpaper({ store }: { store: NotebookStore }) {
  const [owner] = useState(() => store.settings.owner);
  return (
    <div className="face back endpaper">
      <div className="owner">
        <small>Milik</small>
        <input
          className="owner-name"
          maxLength={30}
          spellCheck={false}
          autoComplete="off"
          placeholder="nama kamu"
          aria-label="Nama pemilik"
          defaultValue={owner}
          onInput={(e) => store.setField("owner", e.currentTarget.value)}
        />
      </div>
      <div className="shade" />
      <div className="cast" />
    </div>
  );
});

/** Sisi tebal papan sampul depan. */
function CoverEdges() {
  const h = H + 16;
  const w = W + 10;
  return (
    <>
      <i className="edge-c" style={{ left: W + 8, top: -8, width: TC, height: h, transformOrigin: "0 0", transform: "rotateY(-90deg)" }} />
      <i className="edge-c" style={{ left: -2, top: -8 - TC, width: w, height: TC, transformOrigin: "0 100%", transform: "rotateX(-90deg)" }} />
      <i className="edge-c" style={{ left: -2, top: H + 8, width: w, height: TC, transformOrigin: "0 0", transform: "rotateX(90deg)" }} />
    </>
  );
}

interface LeafProps {
  i: number;
  /** Halaman di sisi depan dan belakang (-1 = tidak ada). */
  pf: number;
  pb: number;
  store: NotebookStore;
}

export const Leaf = memo(function Leaf({ i, pf, pb, store }: LeafProps) {
  return (
    <div className={i === 0 ? "leaf cover" : "leaf"} data-i={i}>
      {i === 0 ? (
        <>
          <CoverFront store={store} />
          <Endpaper store={store} />
          <CoverEdges />
        </>
      ) : (
        <>
          <PaperFace side="front" p={pf} store={store} />
          <PaperFace side="back" p={pb} store={store} />
        </>
      )}
      {/* Tempat mesin memasang pita saat halaman terbang; React tidak pernah mengisinya. */}
      <div className="rig-host" />
    </div>
  );
});

/** Sampul belakang yang diam, tempat tumpukan lembar bersandar. */
export function BackCover() {
  const w = W + 10;
  const h = H + 16;
  return (
    <div className="back-cover">
      <div className="face-top" />
      <i className="edge-c" style={{ left: w, top: 0, width: TC, height: h, transformOrigin: "0 0", transform: "rotateY(90deg)" }} />
      <i className="edge-c" style={{ left: 0, top: -TC, width: w, height: TC, transformOrigin: "0 100%", transform: "rotateX(90deg)" }} />
      <i className="edge-c" style={{ left: 0, top: h, width: w, height: TC, transformOrigin: "0 0", transform: "rotateX(-90deg)" }} />
    </div>
  );
}

/** Sisi tumpukan kertas (tebal tumpukan di kiri dan kanan berubah saat lembar dibalik). */
export function StackBlock({ side, ref }: { side: 1 | -1; ref: React.Ref<HTMLDivElement> }) {
  const x0 = side > 0 ? 0 : -W;
  return (
    <div className="blk" ref={ref}>
      <i className="e" style={{ left: side > 0 ? W : -W, top: 0 }} />
      <i className="b" style={{ left: x0, top: H }} />
      <i className="t" style={{ left: x0, top: -80 }} />
    </div>
  );
}
