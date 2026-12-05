/**
 * Mesin buku 3D: sudut tiap lembar, animasi, seret, kamera, bayangan, dan
 * lengkung kertas. React merender markup (lembar, wajah, textarea); mesin ini
 * hanya menulis gaya inline pada node tersebut tiap frame, karena animasi 60fps
 * tidak boleh lewat render React.
 */
import { BEND_MAX, BEND_SEGS, H, MAX_FLURRY, TC, W } from "./constants";
import { sOfPage, type Mode } from "./layout";
import { sfx } from "./audio";

/* ---------- util ---------- */
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const rad = (d: number) => (d * Math.PI) / 180;
const smooth = (t: number) => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

// Cache nilai terakhir supaya tidak menulis gaya yang sama berulang.
const tCache = new WeakMap<HTMLElement, string>();
const oCache = new WeakMap<HTMLElement, number>();
const wCache = new WeakMap<HTMLElement, number>();
function setT(el: HTMLElement, v: string) {
  if (tCache.get(el) !== v) {
    tCache.set(el, v);
    el.style.transform = v;
  }
}
function setO(el: HTMLElement | null, v: number) {
  if (!el) return;
  v = Math.round(v * 100) / 100;
  if (oCache.get(el) !== v) {
    oCache.set(el, v);
    el.style.opacity = String(v);
  }
}
function setW(el: HTMLElement | null, v: number) {
  if (!el) return;
  v = Math.round(v);
  if (wCache.get(el) !== v) {
    wCache.set(el, v);
    el.style.width = v + "px";
  }
}

/* ---------- tipe ---------- */
interface Face {
  el: HTMLElement;
  ta: HTMLTextAreaElement | null;
  shade: HTMLElement | null;
  cast: HTMLElement | null;
}
interface Tween {
  from: number;
  to: number;
  dur: number;
  t0: number;
  ease: (t: number) => number;
  started: boolean;
  sound: boolean;
}
interface Seg {
  seg: HTMLElement;
  shF: HTMLElement | null;
  shB: HTMLElement | null;
}
interface Rig {
  el: HTMLElement;
  segs: Seg[];
  M: number;
  w: number[];
  wsum: number;
  tasF: HTMLTextAreaElement[];
  tasB: HTMLTextAreaElement[];
}
interface Leaf {
  i: number;
  root: HTMLElement;
  host: HTMLElement | null;
  F: Face;
  B: Face;
  angle: number; // sudut sebenarnya (0 = di kanan, 180 = di kiri)
  a: number; // sudut tampilan (termasuk angkat saat hover)
  target: number;
  tw: Tween | null;
  lift: number;
  liftT: number;
  vis: boolean;
  rig: Rig | null;
  pa: number;
  v: number;
  leadS: number;
}
interface Block {
  el: HTMLElement;
  e: HTMLElement;
  b: HTMLElement;
  t: HTMLElement;
  vis: boolean;
}
interface DragState {
  on: boolean;
  lf: Leaf | null;
  dir: number;
  x0: number;
  startEdge: number;
  g: number;
  samples: { t: number; x: number }[];
}
interface Pending {
  pid: number;
  x: number;
  y: number;
  dir: number;
  fromZone: boolean;
  started: boolean | "blocked";
}

export interface EngineNodes {
  desk: HTMLElement;
  stage: HTMLElement;
  cam: HTMLElement;
  tilt: HTMLElement;
  cam2: HTMLElement;
  tilt2: HTMLElement;
  shL: HTMLElement;
  shR: HTMLElement;
  blkR: HTMLElement;
  blkL: HTMLElement;
  zoneL: HTMLElement;
  zoneR: HTMLElement;
}
export interface EngineHost {
  /** Jumlah lembar yang sudah dibalik berubah. `silent` = bukan aksi pengguna. */
  onNav(s: number, silent: boolean): void;
  /** Redupkan panggung sebentar saat lompat jauh. */
  setDip(on: boolean): void;
}

const FIELD = ".page-text, .cover-title, .owner-name";

export class BookEngine {
  private leaves: Leaf[] = [];
  private N = 0;
  private mode: Mode = "spread";
  private K = 1;
  private dz = 1;
  private zTop = 0;
  private raf = 0;
  private lastNow = 0;
  private dead = false;
  private dipping = false;
  private focusMode = false;
  private pnx = 0;
  private pny = 0;
  private cam3 = { rx: 15, ry: 0, trx: 15, try: 0 };
  private drag: DragState = { on: false, lf: null, dir: 0, x0: 0, startEdge: 0, g: 1, samples: [] };
  private pend: Pending | null = null;
  private wheel = { acc: 0, timer: 0 as unknown as ReturnType<typeof setTimeout>, locked: false };
  private blkR: Block;
  private blkL: Block;
  private cleanups: (() => void)[] = [];
  private readonly reduced: boolean;

  constructor(
    private nodes: EngineNodes,
    private host: EngineHost,
  ) {
    this.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.blkR = this.makeBlock(nodes.blkR);
    this.blkL = this.makeBlock(nodes.blkL);
    this.attach();
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    clearTimeout(this.wheel.timer);
    this.leaves.forEach((lf) => this.rigOff(lf));
    this.cleanups.forEach((fn) => fn());
    this.cleanups = [];
  }

  /* ======================================================================
     Pemasangan
     ====================================================================== */
  private on<T extends EventTarget>(
    target: T,
    type: string,
    fn: (e: never) => void,
    opts?: AddEventListenerOptions,
  ) {
    target.addEventListener(type, fn as EventListener, opts);
    this.cleanups.push(() => target.removeEventListener(type, fn as EventListener, opts));
  }

  private attach() {
    const { stage, desk, zoneL, zoneR } = this.nodes;
    this.on(stage, "pointerdown", (e: PointerEvent) => this.onPointerDown(e));
    this.on(window, "pointermove", (e: PointerEvent) => this.onPointerMove(e), { passive: true });
    this.on(window, "pointerup", (e: PointerEvent) => this.onPointerUp(e));
    this.on(window, "pointercancel", (e: PointerEvent) => this.onPointerCancel(e));
    this.hoverLift(zoneR, 1);
    this.hoverLift(zoneL, -1);

    // gulir horizontal (trackpad) membalik halaman
    this.on(
      desk,
      "wheel",
      (e: WheelEvent) => {
        if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
        e.preventDefault();
        const w = this.wheel;
        clearTimeout(w.timer);
        w.timer = setTimeout(() => {
          w.locked = false;
          w.acc = 0;
        }, 160);
        if (w.locked) return;
        w.acc += e.deltaX;
        if (Math.abs(w.acc) > 60) {
          this.goTo(this.logicalS() + (w.acc > 0 ? 1 : -1));
          w.locked = true;
          w.acc = 0;
        }
      },
      { passive: false },
    );

    // kemiringan buku mengikuti kursor
    this.on(desk, "pointermove", (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || this.reduced) return;
      const r = desk.getBoundingClientRect();
      this.pnx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      this.pny = ((e.clientY - r.top) / r.height - 0.5) * 2;
      this.tiltTargets();
      this.kick();
    });
  }

  private makeBlock(el: HTMLElement): Block {
    return {
      el,
      e: el.querySelector<HTMLElement>(".e")!,
      b: el.querySelector<HTMLElement>(".b")!,
      t: el.querySelector<HTMLElement>(".t")!,
      vis: true,
    };
  }

  private faceOf(el: HTMLElement): Face {
    return {
      el,
      ta: el.querySelector<HTMLTextAreaElement>("textarea"),
      shade: el.querySelector<HTMLElement>(".shade"),
      cast: el.querySelector<HTMLElement>(".cast"),
    };
  }

  private makeLeaf(i: number, root: HTMLElement): Leaf {
    return {
      i,
      root,
      host: root.querySelector<HTMLElement>(":scope > .rig-host"),
      F: this.faceOf(root.querySelector<HTMLElement>(":scope > .face.front")!),
      B: this.faceOf(root.querySelector<HTMLElement>(":scope > .face.back")!),
      angle: 0,
      a: 0,
      target: 0,
      tw: null,
      lift: 0,
      liftT: 0,
      vis: true,
      rig: null,
      pa: 0,
      v: 0,
      leadS: 0,
    };
  }

  /** Cocokkan state mesin dengan lembar yang kini ada di DOM (setelah React commit). */
  syncLeaves(n: number, mode: Mode) {
    this.mode = mode;
    this.N = n;
    const roots = new Map<number, HTMLElement>();
    this.nodes.tilt.querySelectorAll<HTMLElement>(":scope > .leaf").forEach((r) => roots.set(Number(r.dataset.i), r));
    const next: Leaf[] = [];
    for (let i = 0; i < n; i++) {
      const root = roots.get(i);
      if (!root) continue;
      const old = this.leaves[i];
      next.push(old && old.root === root ? old : this.makeLeaf(i, root));
    }
    this.leaves = next;
    this.dz = clamp(30 / Math.max(n, 1), 0.3, 2.4);
    this.zTop = 2 * TC + n * this.dz + 1;
    const t = `translateZ(${this.zTop}px)`;
    this.nodes.zoneL.style.transform = t;
    this.nodes.zoneR.style.transform = t;
    this.tiltTargets();
    this.updateInteractive();
    this.render();
  }

  setK(k: number) {
    this.K = k;
  }
  setFocusMode(on: boolean) {
    this.focusMode = on;
    this.tiltTargets();
    this.kick();
  }

  /** Letakkan buku di posisi `s` tanpa animasi. */
  setPosition(s: number, silent = true) {
    s = clamp(s, 0, this.N);
    this.leaves.forEach((lf, i) => {
      this.rigOff(lf);
      lf.angle = lf.target = i < s ? 180 : 0;
      lf.tw = null;
      lf.lift = lf.liftT = 0;
    });
    this.afterNav(silent);
    this.render();
  }

  logicalS(): number {
    let s = 0;
    for (const lf of this.leaves) if (lf.target >= 90) s++;
    return s;
  }

  /* ======================================================================
     Kamera
     ====================================================================== */
  private tiltTargets() {
    const base = this.mode === "single" ? 10 : 15;
    const f = this.focusMode ? 0.3 : 1;
    this.cam3.trx = (this.focusMode ? 5 : base) - this.pny * 2.2 * f;
    this.cam3.try = this.pnx * 4.5 * f;
  }

  /* ======================================================================
     Animasi
     ====================================================================== */
  private kick() {
    if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.loop);
  }

  private tweenLeaf(lf: Leaf, to: number, o: { dur?: number; delay?: number; ease?: (t: number) => number; sound?: boolean } = {}) {
    const dist = Math.abs(to - lf.angle);
    lf.target = to;
    lf.liftT = 0;
    if (dist < 0.01) {
      lf.tw = null;
      lf.angle = to;
      this.kick();
      return;
    }
    let dur = o.dur ?? 900;
    if (dist < 179) dur = Math.max(this.reduced ? 100 : 240, dur * Math.max(dist / 180, 0.3));
    lf.tw = {
      from: lf.angle,
      to,
      dur,
      t0: performance.now() + (o.delay ?? 0),
      ease: o.ease ?? easeInOut,
      started: false,
      sound: o.sound !== false,
    };
    this.kick();
  }

  private loop = (now: number) => {
    this.raf = 0;
    if (this.dead) return;
    const dtms = clamp(now - this.lastNow, 8, 64);
    this.lastNow = now;
    let active = false;
    let settled = false;
    let flying = 0;
    for (const lf of this.leaves) if (lf.tw && now >= lf.tw.t0) flying++;
    for (const lf of this.leaves) {
      const tw = lf.tw;
      if (tw) {
        active = true;
        const t = now - tw.t0;
        if (t >= 0) {
          if (!tw.started) {
            tw.started = true;
            if (tw.sound) sfx.flip(tw.dur);
          }
          this.rigOn(lf, flying > 3);
          const pr = clamp(t / tw.dur, 0, 1);
          lf.angle = tw.from + (tw.to - tw.from) * tw.ease(pr);
          if (pr >= 1) {
            lf.angle = tw.to;
            lf.tw = null;
            settled = true;
            if (tw.sound) sfx.thud();
          }
        }
      }
      if (this.drag.lf === lf) this.rigOn(lf, false);
      if (lf.rig) {
        // arah dan kecepatan gerak menentukan ke mana halaman melengkung
        const vel = ((lf.angle - lf.pa) / dtms) * 16.7;
        lf.v = lf.v * 0.6 + vel * 0.4;
        lf.leadS += (Math.tanh(lf.v / 2.5) - lf.leadS) * (1 - Math.exp(-dtms / 90));
        if (!lf.tw && this.drag.lf !== lf) {
          this.rigOff(lf);
          lf.v = 0;
          lf.leadS = 0;
        } else active = true;
      }
      lf.pa = lf.angle;
      const dl = lf.liftT - lf.lift;
      if (Math.abs(dl) > 0.05) {
        lf.lift += dl * 0.22;
        active = true;
      } else if (lf.lift !== lf.liftT) lf.lift = lf.liftT;
    }
    const c = this.cam3;
    const ex = c.trx - c.rx;
    const ey = c.try - c.ry;
    if (Math.abs(ex) > 0.01 || Math.abs(ey) > 0.01) {
      c.rx += ex * 0.1;
      c.ry += ey * 0.1;
      active = true;
    } else {
      c.rx = c.trx;
      c.ry = c.try;
    }
    if (this.drag.on) active = true;
    this.render();
    if (settled) this.updateInteractive();
    if (active) this.kick();
  };

  private render() {
    const n = this.N;
    if (!n || !this.leaves.length) return;
    const leaves = this.leaves;
    const { cam, cam2, tilt, tilt2, shL, shR } = this.nodes;
    let p = 0;
    for (const lf of leaves) {
      p += lf.angle;
      lf.a = clamp(lf.angle + (lf.target >= 90 ? -lf.lift : lf.lift), 0, 180);
    }
    p /= 180;

    // kamera menggeser buku supaya sampul tertutup dan halaman terbuka selalu di tengah
    let shift = -W / 2;
    if (this.mode === "spread") {
      if (p <= 1) shift = (-W / 2) * (1 - smooth(p));
      else if (p >= n - 1) shift = (W / 2) * smooth(p - (n - 1));
      else shift = 0;
    }
    const camT = `translate3d(${shift.toFixed(2)}px,0,0)`;
    const tiltT = `rotateX(${this.cam3.rx.toFixed(2)}deg) rotateY(${this.cam3.ry.toFixed(2)}deg)`;
    const origin = `${(-shift).toFixed(1)}px 50% 0`;
    setT(cam, camT);
    setT(cam2, camT);
    tilt.style.transformOrigin = origin;
    tilt2.style.transformOrigin = origin;
    setT(tilt, tiltT);
    setT(tilt2, tiltT);

    setO(shL, clamp(p, 0, 1));
    setO(shR, clamp(n - p, 0, 1));
    this.setBlock(this.blkR, Math.max(0, n - p - 1) * this.dz);
    this.setBlock(this.blkL, Math.max(0, p - 1) * this.dz);

    const lo = Math.floor(p) - 4;
    const hi = Math.ceil(p) + 3;
    for (let i = 0; i < leaves.length; i++) {
      const lf = leaves[i];
      const moving = lf.tw || this.drag.lf === lf || lf.lift > 0.05 || (lf.angle > 0.01 && lf.angle < 179.99);
      const show = !!moving || (i >= lo && i <= hi);
      if (show !== lf.vis) {
        lf.root.style.display = show ? "" : "none";
        lf.vis = show;
      }
      if (!show) continue;

      const a = lf.a;
      const zR = TC + (n - i) * this.dz;
      const zL = TC + i * this.dz;
      const z = zR + (zL - zR) * (a / 180);
      setT(lf.root, `translate3d(0,0,${z.toFixed(2)}px) rotateY(${(-a).toFixed(2)}deg)`);

      // pencahayaan: sisi yang menghadap menjauhi cahaya lebih gelap
      const t = rad(a);
      const s = Math.sin(t);
      const c = Math.cos(t);
      const bF = Math.max(0, 0.45 * s + 0.82 * c) / 0.82;
      const bB = Math.max(0, -0.45 * s - 0.82 * c) / 0.82;
      setO(lf.F.shade, 0.5 * (1 - bF));
      setO(lf.B.shade, 0.5 * (1 - bB));
      if (lf.rig) this.updateRig(lf, a);

      // bayangan jatuh dari lembar di atasnya
      let fo = 0;
      let fw = 0;
      let bo = 0;
      let bw = 0;
      if (i > 0 && a < 90) {
        const ua = leaves[i - 1].a;
        if (ua > 0.8 && ua < 90) {
          const u = rad(ua);
          fo = 0.6 * Math.pow(Math.sin(u), 0.8);
          fw = W * Math.cos(u) + 30;
        }
      }
      if (i < n - 1 && a > 90) {
        const ub = leaves[i + 1].a;
        if (ub > 90 && ub < 179.2) {
          const u = rad(180 - ub);
          bo = 0.6 * Math.pow(Math.sin(u), 0.8);
          bw = W * Math.cos(u) + 30;
        }
      }
      setO(lf.F.cast, fo);
      setW(lf.F.cast, fw);
      setO(lf.B.cast, bo);
      setW(lf.B.cast, bw);
    }
  }

  private setBlock(b: Block, h: number) {
    if (h < 0.05) {
      if (b.vis) {
        b.el.style.display = "none";
        b.vis = false;
      }
      return;
    }
    if (!b.vis) {
      b.el.style.display = "";
      b.vis = true;
    }
    const s = Math.min(1, h / 80).toFixed(4);
    b.e.style.transform = `translateZ(${TC}px) rotateY(-90deg) scaleX(${s})`;
    b.b.style.transform = `translateZ(${TC}px) rotateX(90deg) scaleY(${s})`;
    b.t.style.transform = `translateZ(${TC}px) rotateX(-90deg) scaleY(${s})`;
  }

  /* ======================================================================
     Lengkung kertas: saat terbang, halaman diganti rangkaian pita bersarang
     (salinan visual halaman) yang masing-masing menekuk sedikit dari pita
     sebelumnya. Sampul tetap kaku seperti papan.
     ====================================================================== */
  private cloneFace(src: Element, left: number): HTMLElement {
    const c = src.cloneNode(true) as HTMLElement;
    c.style.cssText = `left:${left}px;right:auto;bottom:auto;width:${W}px;height:${H}px`;
    const so = src.querySelector("textarea");
    const co = c.querySelector("textarea");
    if (co) {
      co.value = so ? so.value : "";
      co.readOnly = true;
      co.tabIndex = -1;
      co.removeAttribute("data-p");
      co.removeAttribute("aria-label");
    }
    const cast = c.querySelector<HTMLElement>(".cast");
    if (cast) cast.style.opacity = "0";
    return c;
  }

  private rigOn(lf: Leaf, many: boolean) {
    if (lf.rig || lf.i === 0 || !lf.host) return;
    const M = many ? 4 : BEND_SEGS;
    const sw = W / M;
    const el = document.createElement("div");
    el.className = "rig";
    const segs: Seg[] = [];
    const w: number[] = [];
    const tasF: HTMLTextAreaElement[] = [];
    const tasB: HTMLTextAreaElement[] = [];
    let parent: HTMLElement = el;
    let wsum = 0;
    const srcF = lf.F.el.firstElementChild!;
    const srcB = lf.B.el.firstElementChild!;
    for (let i = 0; i < M; i++) {
      const seg = document.createElement("div");
      seg.className = "seg";
      seg.style.left = (i === 0 ? 0 : sw) + "px";
      const sf = document.createElement("div");
      sf.className = "sl sf";
      const sb = document.createElement("div");
      sb.className = "sl sb";
      // tumpang tindih agar tidak ada retakan antarpita
      sf.style.width = sb.style.width = sw + 4 + "px";
      const cf = this.cloneFace(srcF, -i * sw);
      const cb = this.cloneFace(srcB, -(W - (i + 1) * sw));
      sf.append(cf);
      sb.append(cb);
      seg.append(sf, sb);
      parent.append(seg);
      const tf = cf.querySelector("textarea");
      const tb = cb.querySelector("textarea");
      if (tf) tasF.push(tf);
      if (tb) tasB.push(tb);
      segs.push({ seg, shF: cf.querySelector<HTMLElement>(".shade"), shB: cb.querySelector<HTMLElement>(".shade") });
      const wi = i > 0 ? M - i + 2 : 0;
      w.push(wi);
      wsum += wi;
      parent = seg;
    }
    lf.host.append(el);
    lf.F.el.style.opacity = "0";
    lf.B.el.style.opacity = "0";
    lf.rig = { el, segs, M, w, wsum, tasF, tasB };
  }

  private rigOff(lf: Leaf) {
    if (!lf.rig) return;
    lf.rig.el.remove();
    lf.rig = null;
    lf.F.el.style.opacity = "";
    lf.B.el.style.opacity = "";
  }

  private updateRig(lf: Leaf, a: number) {
    const rg = lf.rig!;
    const lead = lf.leadS * BEND_MAX * Math.sin(rad(a));
    let abs = a;
    for (let i = 0; i < rg.M; i++) {
      const sg = rg.segs[i];
      if (i > 0) {
        const d = (lead * rg.w[i]) / rg.wsum;
        abs += d;
        setT(sg.seg, `rotateY(${(-d).toFixed(2)}deg)`);
      }
      const t = rad(clamp(abs, 0, 180));
      const sn = Math.sin(t);
      const cs = Math.cos(t);
      setO(sg.shF, 0.5 * (1 - Math.max(0, 0.45 * sn + 0.82 * cs) / 0.82));
      setO(sg.shB, 0.5 * (1 - Math.max(0, -0.45 * sn - 0.82 * cs) / 0.82));
    }
  }

  /** Teks halaman berubah saat lembarnya sedang terbang: perbarui salinan pitanya. */
  syncRig(ta: HTMLTextAreaElement) {
    const root = ta.closest<HTMLElement>(".leaf");
    const lf = root ? this.leaves[Number(root.dataset.i)] : undefined;
    if (!lf || !lf.rig) return;
    const list = lf.F.ta === ta ? lf.rig.tasF : lf.rig.tasB;
    list.forEach((t) => {
      t.value = ta.value;
    });
  }

  /* ======================================================================
     Navigasi
     ====================================================================== */
  /** Lepas fokus dari kolom tulis sebelum pindah halaman. */
  releaseFocus() {
    const a = document.activeElement as HTMLElement | null;
    if (a && a.matches && a.matches(FIELD)) a.blur();
  }

  goTo(target: number) {
    if (this.dipping) return;
    target = clamp(target, 0, this.N);
    const cur = this.logicalS();
    if (target === cur) return;
    this.releaseFocus();
    sfx.unlock();
    const fwd = target > cur;
    const count = Math.abs(target - cur);
    if (count > MAX_FLURRY && !this.reduced) {
      this.dipJump(target);
      return;
    }
    const dur = this.reduced ? 140 : count === 1 ? 900 : 640;
    const gap = count > 1 ? clamp((1400 - dur) / count, 24, 120) : 0;
    for (let k = 0; k < count; k++) {
      if (fwd) this.tweenLeaf(this.leaves[cur + k], 180, { dur, delay: k * gap });
      else this.tweenLeaf(this.leaves[cur - 1 - k], 0, { dur, delay: k * gap });
    }
    this.afterNav(false);
  }

  goToPage(p: number) {
    this.goTo(sOfPage(this.mode, p));
  }

  private dipJump(target: number) {
    const cur = this.logicalS();
    this.dipping = true;
    this.host.setDip(true);
    setTimeout(() => {
      if (this.dead) return;
      this.setPosition(target > cur ? target - 6 : target + 6, false);
      this.host.setDip(false);
      setTimeout(() => {
        this.dipping = false;
        if (!this.dead) this.goTo(target);
      }, 140);
    }, 180);
  }

  /** Lembar mana yang boleh diklik atau diketik sekarang. */
  updateInteractive() {
    const s = this.logicalS();
    const N = this.N;
    this.leaves.forEach((lf, i) => {
      const idle = !lf.tw && this.drag.lf !== lf;
      const prevIdle = i === 0 || !this.leaves[i - 1].tw;
      const nextIdle = i === N - 1 || !this.leaves[i + 1].tw;
      const fLive = idle && prevIdle && i === s && lf.target < 90;
      const bLive = idle && nextIdle && i === s - 1 && lf.target >= 90;
      lf.F.el.classList.toggle("live", fLive);
      lf.B.el.classList.toggle("live", bLive);
      if (lf.F.ta) lf.F.ta.tabIndex = fLive ? 0 : -1;
      if (lf.B.ta) lf.B.ta.tabIndex = bLive ? 0 : -1;
    });
  }

  private afterNav(silent: boolean) {
    this.updateInteractive();
    this.host.onNav(this.logicalS(), silent);
  }

  /* ======================================================================
     Menarik halaman (mouse, sentuh, pena)
     ====================================================================== */
  private startDrag(dir: number, g: number): boolean {
    const s = this.logicalS();
    const lf = dir > 0 ? this.leaves[s] : this.leaves[s - 1];
    if (!lf || lf.tw) return false;
    const d = this.drag;
    d.on = true;
    d.lf = lf;
    d.dir = dir;
    d.g = g;
    d.startEdge = W * Math.cos(rad(lf.angle));
    d.samples = [];
    lf.liftT = 0;
    lf.lift = 0;
    return true;
  }

  private onPointerDown(e: PointerEvent) {
    sfx.unlock();
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const z = (e.target as Element).closest?.(".zone");
    if (z) {
      this.pend = { pid: e.pointerId, x: e.clientX, y: e.clientY, dir: z.classList.contains("r") ? 1 : -1, fromZone: true, started: false };
      try {
        (z as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        /* abaikan */
      }
      e.preventDefault();
    } else if (e.pointerType !== "mouse") {
      this.pend = { pid: e.pointerId, x: e.clientX, y: e.clientY, dir: 0, fromZone: false, started: false };
    }
  }

  private onPointerMove(e: PointerEvent) {
    const pend = this.pend;
    if (!pend || e.pointerId !== pend.pid) return;
    const dx = e.clientX - pend.x;
    const dy = e.clientY - pend.y;
    if (!pend.started) {
      if (Math.hypot(dx, dy) < 7) return;
      let dir = pend.dir;
      if (!pend.fromZone) {
        if (Math.abs(dx) < Math.abs(dy) * 1.2) {
          this.pend = null;
          return;
        }
        dir = dx < 0 ? 1 : -1;
      }
      const g = pend.fromZone && this.mode === "spread" ? 1 : 2;
      if (!this.startDrag(dir, g)) {
        pend.started = "blocked";
        return;
      }
      pend.started = true;
      this.drag.x0 = pend.x;
      this.releaseFocus();
    }
    if (pend.started !== true) return;
    const d = this.drag;
    const edgeX = clamp(d.startEdge + (d.g * (e.clientX - d.x0)) / this.K, -W, W);
    d.lf!.angle = (Math.acos(edgeX / W) * 180) / Math.PI;
    d.samples.push({ t: e.timeStamp, x: e.clientX });
    if (d.samples.length > 12) d.samples.shift();
    this.kick();
  }

  private onPointerUp(e: PointerEvent) {
    const p = this.pend;
    if (!p || e.pointerId !== p.pid) return;
    this.pend = null;
    if (p.started === true) {
      const d = this.drag;
      const lf = d.lf!;
      const a = lf.angle;
      const sm = d.samples;
      let vx = 0;
      if (sm.length > 1) {
        const last = sm[sm.length - 1];
        let first = sm[0];
        for (const q of sm) {
          if (last.t - q.t <= 110) {
            first = q;
            break;
          }
        }
        vx = (((last.x - first.x) / Math.max(1, last.t - first.t)) * 1000) / this.K;
      }
      const toEnd = Math.abs(vx) > 450 ? vx < 0 : a > 90;
      d.on = false;
      d.lf = null;
      this.tweenLeaf(lf, toEnd ? 180 : 0, { dur: 560, ease: easeOut });
      this.afterNav(false);
    } else if (p.started === false && p.fromZone) {
      this.goTo(this.logicalS() + p.dir);
    }
  }

  private onPointerCancel(e: PointerEvent) {
    const p = this.pend;
    if (!p || e.pointerId !== p.pid) return;
    if (p.started === true) {
      const d = this.drag;
      const lf = d.lf;
      d.on = false;
      d.lf = null;
      if (lf) this.tweenLeaf(lf, lf.target, { dur: 400, ease: easeOut });
    }
    this.pend = null;
  }

  /** Sudut halaman terangkat saat disorot (mouse). */
  private hoverLift(zone: HTMLElement, dir: number) {
    this.on(zone, "pointerenter", (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || this.drag.on || this.reduced) return;
      const s = this.logicalS();
      const lf = dir > 0 ? this.leaves[s] : this.leaves[s - 1];
      if (lf && !lf.tw) {
        lf.liftT = 9;
        this.kick();
      }
    });
    this.on(zone, "pointerleave", () => {
      if (this.drag.on) return;
      this.leaves.forEach((lf) => {
        if (lf.liftT) {
          lf.liftT = 0;
          this.kick();
        }
      });
    });
  }
}
