"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { BookEngine } from "@/lib/engine";
import { createEditor } from "@/lib/editing";
import { leafCount, pageOf, type Mode } from "@/lib/layout";
import type { NotebookStore } from "@/lib/store";
import { BackCover, Leaf, StackBlock } from "./Faces";

interface Props {
  store: NotebookStore;
  pageCount: number;
  mode: Mode;
  K: number;
  /** Jumlah lembar yang sudah terbalik saat pertama muncul. */
  initialS: number;
  /** Jumlah lembar yang sudah terbalik sekarang (untuk menampilkan zona tarik). */
  nav: number;
  deskRef: RefObject<HTMLElement | null>;
  stageRef: RefObject<HTMLElement | null>;
  measRef: RefObject<HTMLTextAreaElement | null>;
  onEngine: (e: BookEngine | null) => void;
  onNav: (s: number, silent: boolean) => void;
  onDip: (on: boolean) => void;
}

const FIELD = ".page-text, .cover-title, .owner-name";
const isField = (el: Element | null) => !!el && el.matches(FIELD);

/**
 * Buku itu sendiri. React merender lembar dan wajahnya sekali; setelah itu
 * `BookEngine` menggerakkannya lewat gaya inline (tanpa render ulang per frame).
 * Komponen ini dipasang ulang (key berubah) saat buku perlu dibangun dari awal,
 * misalnya setelah font berganti atau layar berpindah antara mode satu dan dua halaman.
 */
export function Book({ store, pageCount, mode, K, initialS, nav, deskRef, stageRef, measRef, onEngine, onNav, onDip }: Props) {
  const camRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const cam2Ref = useRef<HTMLDivElement>(null);
  const tilt2Ref = useRef<HTMLDivElement>(null);
  const shLRef = useRef<HTMLDivElement>(null);
  const shRRef = useRef<HTMLDivElement>(null);
  const blkRRef = useRef<HTMLDivElement>(null);
  const blkLRef = useRef<HTMLDivElement>(null);
  const zoneLRef = useRef<HTMLDivElement>(null);
  const zoneRRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<BookEngine | null>(null);
  const positionedFor = useRef<BookEngine | null>(null);
  const hostRef = useRef({ onNav, onDip });
  const N = leafCount(mode, pageCount);

  useLayoutEffect(() => {
    hostRef.current = { onNav, onDip };
  });

  // Mesin dibuat sekali per pemasangan dan dibersihkan saat dilepas (aman untuk StrictMode).
  useLayoutEffect(() => {
    const engine = new BookEngine(
      {
        desk: deskRef.current!,
        stage: stageRef.current!,
        cam: camRef.current!,
        tilt: tiltRef.current!,
        cam2: cam2Ref.current!,
        tilt2: tilt2Ref.current!,
        shL: shLRef.current!,
        shR: shRRef.current!,
        blkR: blkRRef.current!,
        blkL: blkLRef.current!,
        zoneL: zoneLRef.current!,
        zoneR: zoneRRef.current!,
      },
      {
        onNav: (s, silent) => hostRef.current.onNav(s, silent),
        setDip: (on) => hostRef.current.onDip(on),
      },
    );
    engineRef.current = engine;
    onEngine(engine);
    return () => {
      engine.destroy();
      engineRef.current = null;
      onEngine(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    engineRef.current?.setK(K);
  }, [K]);

  // Setiap kali jumlah lembar berubah, mesin dicocokkan dengan DOM terbaru.
  useLayoutEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.syncLeaves(N, mode);
    if (positionedFor.current !== engine) {
      positionedFor.current = engine;
      engine.setPosition(initialS, true);
    }
    engine.setK(K);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [N, mode]);

  const editor = useMemo(
    () =>
      createEditor({
        store,
        getMeasurer: () => measRef.current,
        getEngine: () => engineRef.current,
        getRoot: () => tiltRef.current,
      }),
    [store, measRef],
  );

  // Bersihkan timer fokus saat dilepas.
  const focusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(focusTimer.current), []);

  const leaves = [];
  for (let i = 0; i < N; i++) {
    leaves.push(<Leaf key={i} i={i} pf={pageOf(mode, pageCount, i, 0)} pb={pageOf(mode, pageCount, i, 1)} store={store} />);
  }

  return (
    <>
      <div className="scene">
        <div className="cam" ref={camRef}>
          <div
            className="tilt"
            ref={tiltRef}
            onInput={(e) => {
              const t = e.target as HTMLElement;
              if (t.classList.contains("page-text") && !(e.nativeEvent as InputEvent).isComposing) editor.onInput(t as HTMLTextAreaElement);
            }}
            onCompositionEnd={(e) => {
              const t = e.target as HTMLElement;
              if (t.classList.contains("page-text")) editor.onInput(t as HTMLTextAreaElement);
            }}
            onKeyDown={editor.onKeyDown}
            onPointerDown={(e) => {
              if (editor.focusFromPaper(e.target as HTMLElement)) e.preventDefault();
            }}
            onClick={(e) => {
              const t = e.target as HTMLElement;
              if (t.closest("input, button")) return;
              const engine = engineRef.current;
              // klik pada sampul membuka buku (tombol dan kolom judul di sampul punya aksinya sendiri)
              if (engine && t.closest(".cover-front") && engine.logicalS() === 0) engine.goTo(1);
            }}
            onFocus={(e) => {
              if (isField(e.target as Element)) engineRef.current?.setFocusMode(true);
            }}
            onBlur={() => {
              clearTimeout(focusTimer.current);
              focusTimer.current = setTimeout(() => engineRef.current?.setFocusMode(isField(document.activeElement)), 0);
            }}
          >
            <div className="dshadow l" ref={shLRef} />
            <div className="dshadow r" ref={shRRef} />
            <BackCover />
            <StackBlock side={1} ref={blkRRef} />
            <StackBlock side={-1} ref={blkLRef} />
            {leaves}
          </div>
        </div>
      </div>
      {/* Lapisan datar untuk zona tarik: transformasinya disamakan oleh mesin, tetapi tidak
          ikut urutan kedalaman 3D, jadi halaman yang terangkat tidak menutupi zona. */}
      <div className="scene overlay">
        <div className="cam" ref={cam2Ref}>
          <div className="tilt" ref={tilt2Ref}>
            <div className={nav <= 0 ? "zone l off" : "zone l"} ref={zoneLRef} />
            <div className={nav >= N ? "zone r off" : "zone r"} ref={zoneRRef} />
          </div>
        </div>
      </div>
    </>
  );
}
