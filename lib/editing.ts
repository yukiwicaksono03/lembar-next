/**
 * Penyuntingan teks lintas halaman. Textarea sengaja tidak dikontrol React
 * (tanpa `value`): kursor, IME, dan undo bawaan browser tetap utuh, dan
 * mengetik tidak merender ulang buku. Perubahan terprogram (teks yang meluap)
 * ditulis langsung ke `.value` setelah React selesai membuat lembar barunya.
 */
import type { KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import type { BookEngine } from "./engine";
import { cascade, makeFits } from "./pagination";
import type { NotebookStore } from "./store";

export interface EditorDeps {
  store: NotebookStore;
  getMeasurer: () => HTMLTextAreaElement | null;
  getEngine: () => BookEngine | null;
  getRoot: () => HTMLElement | null;
}

export function createEditor({ store, getMeasurer, getEngine, getRoot }: EditorDeps) {
  const taOf = (p: number) => getRoot()?.querySelector<HTMLTextAreaElement>(`.page-text[data-p="${p}"]`) ?? null;

  function focusTA(ta: HTMLTextAreaElement, pos: number | null) {
    ta.focus({ preventScroll: true });
    const n = pos ?? ta.value.length;
    try {
      ta.setSelectionRange(n, n);
    } catch {
      /* abaikan */
    }
  }

  function onInput(ta: HTMLTextAreaElement) {
    const meas = getMeasurer();
    const engine = getEngine();
    if (!meas || !engine) return;
    const p = Number(ta.dataset.p);
    store.setText(p, ta.value);
    engine.syncRig(ta);
    const fits = makeFits(meas);
    if (fits(ta.value)) return;

    const res = cascade(store.pages, p, ta.selectionStart, fits);
    // React harus selesai membuat lembar baru (bila ada) sebelum kita menulis ke textarea-nya.
    flushSync(() => store.setPages(res.pages));
    res.changed.forEach((idx) => {
      const t = taOf(idx);
      if (t && t.value !== res.pages[idx]) {
        t.value = res.pages[idx];
        engine.syncRig(t);
      }
    });
    if (res.caret && res.caret.page !== p) {
      engine.goToPage(res.caret.page);
      const t2 = taOf(res.caret.page);
      if (t2) focusTA(t2, res.caret.pos);
    } else if (res.caret) {
      try {
        ta.setSelectionRange(res.caret.pos, res.caret.pos);
      } catch {
        /* abaikan */
      }
    }
  }

  /** Backspace atau panah di batas halaman pindah ke halaman tetangga. */
  function onKeyDown(e: KeyboardEvent<HTMLElement>) {
    const ta = e.target as HTMLTextAreaElement;
    if (!ta.classList?.contains("page-text") || e.nativeEvent.isComposing) return;
    const engine = getEngine();
    if (!engine) return;
    const p = Number(ta.dataset.p);
    const plain = ta.selectionStart === ta.selectionEnd && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey;
    if (!plain) return;
    if ((e.key === "Backspace" || e.key === "ArrowLeft") && ta.selectionStart === 0 && p > 0) {
      e.preventDefault();
      const prev = taOf(p - 1);
      if (e.key === "Backspace" && store.pages[p - 1]) {
        store.setText(p - 1, store.pages[p - 1].slice(0, -1));
        if (prev) {
          prev.value = store.pages[p - 1];
          engine.syncRig(prev);
        }
      }
      engine.goToPage(p - 1);
      if (prev) focusTA(prev, null);
    } else if (e.key === "ArrowRight" && ta.selectionStart === ta.value.length && p < store.pages.length - 1) {
      e.preventDefault();
      engine.goToPage(p + 1);
      const next = taOf(p + 1);
      if (next) focusTA(next, 0);
    }
  }

  /** Ketuk tepi kertas (di luar kolom tulisan) untuk mulai menulis. */
  function focusFromPaper(target: HTMLElement): boolean {
    if (!target.classList.contains("paper")) return false;
    const ta = target.querySelector<HTMLTextAreaElement>(".page-text");
    if (!ta) return false;
    focusTA(ta, null);
    return true;
  }

  return { onInput, onKeyDown, focusFromPaper };
}
