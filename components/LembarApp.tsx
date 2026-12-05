"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import "./book/book.css";
import { Book } from "./book/Book";
import { CoverToolsContext, type PanelId } from "./book/CoverTools";
import { ConfirmModal, MenuPanel, TocPanel, type ModalState } from "./chrome/Panels";
import { StylePanel } from "./chrome/StylePanel";
import { H, W } from "@/lib/constants";
import { sfx } from "@/lib/audio";
import type { BookEngine } from "@/lib/engine";
import { leafCount, pageAtS, sOfPage, visiblePages, type Mode } from "@/lib/layout";
import { COVERS, FONTS, INKS, type CoverKey, type FontKey, type InkKey, type PaperKey, type SizeKey } from "@/lib/options";
import { makeFits, reflowAll } from "@/lib/pagination";
import { setupOffline } from "@/lib/pwa";
import { NotebookStore, defaultDoc, sanitize } from "@/lib/store";
import { loadTypography, typographyVars, type Typography } from "@/lib/typography";

interface Fit {
  K: number;
  mode: Mode;
}
interface BookKey {
  id: number;
  startS: number;
}
type Modal = ModalState & { resolve: (v: boolean) => void };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const hexToRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(",");
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export default function LembarApp() {
  const [store] = useState(() => new NotebookStore());
  const doc = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);

  const [typo, setTypo] = useState<Typography | null>(null);
  const [fit, setFit] = useState<Fit | null>(null);
  const [booted, setBooted] = useState(false);
  const [ready, setReady] = useState(false);
  const [bookKey, setBookKey] = useState<BookKey>({ id: 0, startS: 0 });
  const [nav, setNav] = useState(0);
  const [dip, setDip] = useState(false);
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [modal, setModal] = useState<Modal | null>(null);
  const [toast, setToast] = useState({ text: "", show: false });

  const appRef = useRef<HTMLDivElement>(null);
  const deskRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const measRef = useRef<HTMLTextAreaElement>(null);
  const engineRef = useRef<BookEngine | null>(null);
  const fitRef = useRef<Fit | null>(null);
  const navRef = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mode: Mode = fit?.mode ?? "spread";
  const P = doc.pageCount;
  const N = leafCount(mode, P);

  /* ---------- ukuran layar: skala dan mode satu atau dua halaman ---------- */
  useLayoutEffect(() => {
    const desk = deskRef.current!;
    const compute = () => {
      const r = desk.getBoundingClientRect();
      const kSpread = Math.min((r.width - 24) / (2 * W + 50), (r.height - 8) / (H + 92));
      const kSingle = Math.min((r.width - 16) / (W + 44), (r.height - 8) / (H + 92));
      const next: Mode = kSpread >= 0.6 ? "spread" : "single";
      const K = clamp(next === "spread" ? kSpread : kSingle, 0.2, 1.5);
      const prev = fitRef.current;
      if (prev && prev.mode === next && Math.abs(prev.K - K) < 1e-4) return;
      if (prev && prev.mode !== next) {
        // pindah mode: bawa halaman yang sedang dilihat
        const pc = store.pages.length;
        const page = pageAtS(prev.mode, pc, leafCount(prev.mode, pc), navRef.current);
        const s = navRef.current === 0 ? 0 : sOfPage(next, page);
        setBookKey((k) => ({ ...k, startS: s }));
      }
      fitRef.current = { K, mode: next };
      setFit(fitRef.current);
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(desk);
    return () => ro.disconnect();
  }, [store]);

  // Keyboard layar sentuh: ikuti viewport visual supaya halaman tidak tertutup keyboard.
  useEffect(() => {
    const vv = window.visualViewport;
    const app = appRef.current;
    if (!vv || !app) return;
    const on = () => {
      if (vv.scale > 1.01) return;
      app.style.top = `${vv.offsetTop}px`;
      app.style.height = `${vv.height}px`;
      app.style.bottom = "auto";
    };
    vv.addEventListener("resize", on);
    vv.addEventListener("scroll", on);
    return () => {
      vv.removeEventListener("resize", on);
      vv.removeEventListener("scroll", on);
    };
  }, []);

  /* ---------- memuat font, merapikan halaman, lalu memasang buku ---------- */
  useEffect(() => {
    let off = false;
    const s = store.settings;
    loadTypography(s.font, s.size).then((t) => {
      if (!off) setTypo(t);
    });
    return () => {
      off = true;
    };
  }, [store]);

  useLayoutEffect(() => {
    if (booted || !typo || !fit || !measRef.current) return;
    store.setPages(reflowAll(store.pages, makeFits(measRef.current)));
    const n = leafCount(fit.mode, store.pages.length);
    const pos = store.pos;
    const s = store.firstRun ? 0 : clamp(sOfPage(fit.mode, pos == null ? -1 : Math.min(pos, store.pages.length - 1)), 0, n);
    setBookKey((k) => ({ ...k, startS: s }));
    setBooted(true);
  }, [typo, fit, booted, store]);

  useEffect(() => {
    if (!booted) return;
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, [booted]);

  // Buku sudah tampil, artinya semua berkas yang dibutuhkan sudah dimuat: saatnya menyiapkan mode offline.
  useEffect(() => {
    if (ready) void setupOffline();
  }, [ready]);

  // Pertama kali dibuka: sampul membuka sendiri setelah sebentar.
  useEffect(() => {
    if (!booted || !store.firstRun || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => engineRef.current?.goTo(1), 1100);
    return () => clearTimeout(t);
  }, [booted, store]);

  useEffect(() => sfx.setEnabled(doc.sound), [doc.sound]);

  useEffect(() => {
    const save = () => store.flush();
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [store]);

  /* ---------- callback dari mesin ---------- */
  const handleNav = useCallback(
    (s: number, silent: boolean) => {
      navRef.current = s;
      setNav(s);
      const f = fitRef.current;
      if (!f) return;
      const pc = store.pages.length;
      store.setPos(pageAtS(f.mode, pc, leafCount(f.mode, pc), s), !silent);
    },
    [store],
  );
  const handleEngine = useCallback((e: BookEngine | null) => {
    engineRef.current = e;
  }, []);

  /* ---------- utilitas ---------- */
  const showToast = useCallback((text: string) => {
    setToast({ text, show: true });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast((t) => ({ ...t, show: false })), 2600);
  }, []);
  const ask = useCallback(
    (title: string, body: string, yes: string, danger = false) =>
      new Promise<boolean>((resolve) => setModal({ title, body, yes, danger, resolve })),
    [],
  );
  const answer = useCallback(
    (v: boolean) => {
      if (!modal) return;
      modal.resolve(v);
      setModal(null);
    },
    [modal],
  );

  /** Halaman yang sedang dilihat (-1 = sampul). */
  const currentPage = () => {
    const f = fitRef.current!;
    const pc = store.pages.length;
    return pageAtS(f.mode, pc, leafCount(f.mode, pc), navRef.current);
  };

  /**
   * Bangun ulang buku setelah font, ukuran, atau isi diganti: muat font, ukur ulang
   * garis, rapikan semua halaman, lalu pasang ulang `Book` di halaman yang sama.
   */
  const refreshLayout = useCallback(
    async (page: number) => {
      setDip(true);
      const s = store.settings;
      const t = await loadTypography(s.font, s.size);
      flushSync(() => setTypo(t)); // gaya baru harus terpasang sebelum teks diukur
      if (measRef.current) store.setPages(reflowAll(store.pages, makeFits(measRef.current)));
      const f = fitRef.current!;
      const n = leafCount(f.mode, store.pages.length);
      const startS = page < 0 ? 0 : clamp(sOfPage(f.mode, Math.min(page, store.pages.length - 1)), 1, n);
      setBookKey((k) => ({ id: k.id + 1, startS }));
      setDip(false);
    },
    [store],
  );

  /* ---------- aksi ---------- */
  const togglePanel = (id: PanelId) => setPanel((p) => (p === id ? null : id));

  const changeFont = (k: FontKey) => {
    if (doc.font === k) return;
    const page = currentPage();
    store.update({ font: k });
    void refreshLayout(page);
  };
  const changeSize = (k: SizeKey) => {
    if (doc.size === k) return;
    const page = currentPage();
    store.update({ size: k });
    void refreshLayout(page);
  };

  const addSheet = () => {
    const e = engineRef.current;
    if (!e) return;
    const pages = store.pages;
    const pc = pages.length;
    if (!pages[pc - 1].trim() && !pages[pc - 2].trim()) {
      e.goToPage(pc - 2);
      showToast("Lembar kosong ini sudah siap ditulisi");
      return;
    }
    flushSync(() => store.setPages([...pages, "", ""]));
    e.goToPage(pc);
  };

  const download = () => {
    setPanel(null);
    try {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([store.backup()], { type: "application/json" }));
      a.download = `lembar-cadangan-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      showToast("Unduhan dimulai. Kalau tidak muncul, pakai Salin cadangan.");
    } catch {
      showToast("Unduhan gagal. Coba Salin cadangan.");
    }
  };
  const copy = () => {
    setPanel(null);
    const fail = () => showToast("Tidak bisa menyalin. Coba Unduh cadangan.");
    try {
      navigator.clipboard.writeText(store.backup()).then(() => showToast("Cadangan disalin ke clipboard"), fail);
    } catch {
      fail();
    }
  };
  const restore = async (file: File) => {
    setPanel(null);
    let data = null;
    try {
      data = sanitize(JSON.parse(await file.text()));
    } catch {
      data = null;
    }
    if (!data) return showToast("File itu bukan cadangan Lembar yang valid.");
    if (!(await ask("Pulihkan dari cadangan?", "Isi buku yang sekarang akan diganti dengan isi file ini.", "Pulihkan", true))) return;
    store.replace(data);
    await refreshLayout(-1);
    showToast("Buku dipulihkan");
  };
  const reset = async () => {
    setPanel(null);
    if (!(await ask("Mulai buku kosong?", "Semua halaman akan dikosongkan. Gaya tulisan dan sampul tetap dipakai. Tindakan ini tidak bisa dibatalkan.", "Kosongkan", true))) return;
    const keep = store.settings;
    store.replace({ ...defaultDoc(), title: keep.title, owner: keep.owner, cover: keep.cover, font: keep.font, ink: keep.ink, paper: keep.paper, size: keep.size, sound: keep.sound, pages: ["", "", "", ""] });
    await refreshLayout(-1);
  };
  const tear = async () => {
    setPanel(null);
    const e = engineRef.current;
    const f = fitRef.current;
    if (!e || !f) return;
    const s = e.logicalS();
    const pc = store.pages.length;
    const n = leafCount(f.mode, pc);
    if (s === 0) return showToast("Sampul tidak bisa disobek.");
    let from: number;
    let count: number;
    if (f.mode === "spread") {
      const li = s < n ? s : n - 1;
      if (li === 0) return;
      from = 2 * li - 2;
      count = 2;
    } else {
      const p = pageAtS(f.mode, pc, n, s);
      if (p < 0) return;
      from = p;
      count = 1;
    }
    if (pc - count < 2) return showToast("Buku harus punya minimal satu lembar.");
    const filled = store.pages.slice(from, from + count).some((t) => t.trim());
    const label = count === 2 ? `halaman ${from + 1} dan ${from + 2} (dua sisi lembar ini)` : `halaman ${from + 1}`;
    if (filled && !(await ask("Sobek lembar ini?", `Tulisan di ${label} akan hilang.`, "Sobek", true))) return;
    setDip(true);
    await sleep(180);
    const pages = store.pages.slice();
    pages.splice(from, count);
    if (pages.length % 2) pages.push("");
    store.setPages(pages);
    setBookKey((k) => ({ id: k.id + 1, startS: clamp(s, 1, leafCount(f.mode, pages.length)) }));
    setDip(false);
    showToast("Lembar disobek");
  };

  const toggleSound = () => {
    const next = !doc.sound;
    store.update({ sound: next });
    sfx.setEnabled(next);
    if (next) {
      sfx.unlock();
      sfx.thud();
    }
  };

  /* ---------- keyboard dan klik di luar panel ---------- */
  const latest = useRef({ modal, answer });
  useEffect(() => {
    latest.current = { modal, answer };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      sfx.unlock();
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT");
      const engine = engineRef.current;
      if (e.key === "Escape") {
        if (latest.current.modal) latest.current.answer(false);
        else {
          setPanel(null);
          if (typing) t!.blur();
        }
        return;
      }
      if (latest.current.modal || !engine) return;
      if (e.key === "PageDown") {
        e.preventDefault();
        engine.goTo(engine.logicalS() + 1);
      } else if (e.key === "PageUp") {
        e.preventDefault();
        engine.goTo(engine.logicalS() - 1);
      } else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && t?.tagName !== "BUTTON") {
        if (e.key === "ArrowRight") engine.goTo(engine.logicalS() + 1);
        else if (e.key === "ArrowLeft") engine.goTo(engine.logicalS() - 1);
        else if (e.key === "Home") engine.goTo(0);
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest(".panel, .cover-tools")) setPanel(null);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, []);

  /* ---------- tampilan ---------- */
  const font = FONTS[doc.font];
  const stageStyle = {
    "--k": fit ? fit.K.toFixed(4) : 1,
    "--ink": INKS[doc.ink].c,
    "--ink-rgb": hexToRgb(INKS[doc.ink].c),
    "--cover": COVERS[doc.cover].c,
    "--cover-d": COVERS[doc.cover].d,
    "--hand": `${font.family}, cursive`,
    "--tk": font.tk,
    ...(typo ? typographyVars(typo) : {}),
  } as CSSProperties;

  const coverTools = { store, active: nav === 0, panel, sound: doc.sound, onPanel: togglePanel, onSound: toggleSound, onAdd: addSheet };

  return (
    <div className={ready ? "app ready" : "app"} id="app" ref={appRef} data-mode={mode}>
      <main className="desk" id="desk" ref={deskRef}>
        <div className={dip ? "stage dip" : "stage"} id="stage" ref={stageRef} style={stageStyle} data-paper={doc.paper}>
          <textarea className="page-text meas" ref={measRef} tabIndex={-1} readOnly aria-hidden="true" />
          {booted && fit && (
            <CoverToolsContext.Provider value={coverTools}>
              <Book
                key={`${bookKey.id}-${fit.mode}`}
                store={store}
                pageCount={P}
                mode={fit.mode}
                K={fit.K}
                initialS={bookKey.startS}
                nav={nav}
                deskRef={deskRef}
                stageRef={stageRef}
                measRef={measRef}
                onEngine={handleEngine}
                onNav={handleNav}
                onDip={setDip}
              />
            </CoverToolsContext.Provider>
          )}
        </div>
      </main>

      {panel === "style" && (
        <StylePanel
          settings={doc}
          onFont={changeFont}
          onSize={changeSize}
          onInk={(k: InkKey) => store.update({ ink: k })}
          onPaper={(k: PaperKey) => store.update({ paper: k })}
          onCover={(k: CoverKey) => store.update({ cover: k })}
        />
      )}
      {panel === "toc" && (
        <TocPanel
          title={store.settings.title}
          pages={store.pages}
          family={font.family}
          visible={new Set(visiblePages(mode, N, nav))}
          coverActive={nav === 0}
          onCover={() => {
            setPanel(null);
            engineRef.current?.goTo(0);
          }}
          onPage={(p) => {
            setPanel(null);
            engineRef.current?.goToPage(p);
          }}
        />
      )}
      {panel === "menu" && <MenuPanel tearDisabled={nav === 0} onDownload={download} onCopy={copy} onRestore={restore} onTear={tear} onReset={reset} />}

      {modal && <ConfirmModal modal={modal} onAnswer={answer} />}
      <div className={toast.show ? "toast show" : "toast"} id="toast" role="status" aria-live="polite">
        {toast.text}
      </div>
    </div>
  );
}
