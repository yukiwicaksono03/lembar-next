import { STORAGE_KEY } from "./constants";
import {
  COVERS,
  FONTS,
  INKS,
  PAPERS,
  SIZES,
  type CoverKey,
  type FontKey,
  type InkKey,
  type PaperKey,
  type SizeKey,
} from "./options";

export interface Settings {
  title: string;
  owner: string;
  since: string;
  cover: CoverKey;
  font: FontKey;
  ink: InkKey;
  paper: PaperKey;
  size: SizeKey;
  sound: boolean;
}

export interface NotebookDoc extends Settings {
  v: 1;
  /** Halaman yang terlihat terakhir (-1 = sampul). */
  pos: number | null;
  pages: string[];
}

/** Potret tak berubah yang dibaca React. Teks halaman sengaja tidak ikut (lihat `setText`). */
export type Snapshot = Settings & { pageCount: number; rev: number };
export type SaveStatus = "idle" | "saving" | "ok" | "fail";

const WELCOME =
  "Selamat datang di Lembar.\n\nIni buku catatan yang bisa dibuka lembar demi lembar. Ketuk di mana saja pada halaman untuk mulai menulis.\n\nBalik halaman dengan menarik pojok kertas, mengklik tepinya, atau menggeser jari.";
const TIPS =
  "Beberapa hal kecil:\n\n- Tulisan yang melewati batas halaman lanjut sendiri ke lembar berikutnya.\n- Tombol gaya tulisan, daftar halaman, dan cadangan ada di sampul depan. Balik ke halaman paling depan untuk memakainya.\n- Semua tersimpan otomatis di browser ini.";

function sinceLabel(): string {
  try {
    return "sejak " + new Date().toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  } catch {
    return "";
  }
}

export function defaultDoc(): NotebookDoc {
  return {
    v: 1,
    title: "Catatanku",
    owner: "",
    since: sinceLabel(),
    cover: "kulit",
    font: "caveat",
    ink: "biru",
    paper: "lines",
    size: "m",
    sound: true,
    pos: null,
    pages: [WELCOME, TIPS, "", "", "", ""],
  };
}

const isKey = <T extends string>(table: Record<T, unknown>, v: unknown): v is T =>
  typeof v === "string" && Object.prototype.hasOwnProperty.call(table, v);
const str = (v: unknown, max: number, fallback = "") => (typeof v === "string" ? v.slice(0, max) : fallback);

/** Terima data apa pun (localStorage atau file cadangan) dan kembalikan dokumen yang valid, atau null. */
export function sanitize(data: unknown): NotebookDoc | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d.pages)) return null;
  const base = defaultDoc();
  const pages = d.pages.slice(0, 1000).map((x) => (typeof x === "string" ? x : ""));
  if (pages.length < 2) pages.splice(0, pages.length, "", "");
  if (pages.length % 2) pages.push("");
  return {
    v: 1,
    title: str(d.title, 26, base.title),
    owner: str(d.owner, 30),
    since: str(d.since, 40, base.since),
    cover: isKey(COVERS, d.cover) ? d.cover : base.cover,
    font: isKey(FONTS, d.font) ? d.font : base.font,
    ink: isKey(INKS, d.ink) ? d.ink : base.ink,
    paper: isKey(PAPERS, d.paper) ? d.paper : base.paper,
    size: isKey(SIZES, d.size) ? d.size : base.size,
    sound: d.sound !== false,
    pos: Number.isInteger(d.pos) ? (d.pos as number) : null,
    pages,
  };
}

type Listener = () => void;

/**
 * Sumber kebenaran dokumen. Disimpan di luar React supaya mesin buku (animasi,
 * alur teks) bisa membaca dan menulis secara sinkron. React hanya berlangganan
 * perubahan yang memengaruhi tampilan: pengaturan dan jumlah halaman.
 */
export class NotebookStore {
  readonly firstRun: boolean;
  status: SaveStatus = "idle";

  private doc: NotebookDoc;
  private snap: Snapshot;
  private rev = 0;
  private listeners = new Set<Listener>();
  private statusListeners = new Set<Listener>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private fadeTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    let loaded: NotebookDoc | null = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) loaded = sanitize(JSON.parse(raw));
    } catch {
      /* abaikan, pakai bawaan */
    }
    this.firstRun = loaded === null;
    this.doc = loaded ?? defaultDoc();
    this.snap = this.makeSnap();
  }

  /* ---- langganan React ---- */
  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  getSnapshot = () => this.snap;
  subscribeStatus = (l: Listener) => {
    this.statusListeners.add(l);
    return () => void this.statusListeners.delete(l);
  };
  getStatus = () => this.status;

  /* ---- baca ---- */
  /** Larik halaman yang hidup; jangan disimpan lama, selalu baca lewat getter ini. */
  get pages(): string[] {
    return this.doc.pages;
  }
  get settings(): Settings {
    return this.doc;
  }
  get pos(): number | null {
    return this.doc.pos;
  }

  /* ---- tulis ---- */
  /** Teks satu halaman berubah karena diketik. Tidak memicu render ulang React. */
  setText(p: number, text: string) {
    this.doc.pages[p] = text;
    this.scheduleSave();
  }
  /** Ganti seluruh larik halaman (alur teks, tambah atau sobek lembar). */
  setPages(pages: string[]) {
    this.doc.pages = pages;
    this.emit();
    this.scheduleSave();
  }
  /** Judul dan nama pemilik diketik langsung di sampul; tidak perlu render ulang. */
  setField(key: "title" | "owner", value: string) {
    this.doc[key] = value;
    this.scheduleSave();
  }
  setPos(p: number | null, save = true) {
    this.doc.pos = p;
    if (save) this.scheduleSave();
  }
  update(patch: Partial<Settings>) {
    Object.assign(this.doc, patch);
    this.emit();
    this.scheduleSave();
  }
  replace(doc: NotebookDoc) {
    this.doc = doc;
    this.emit();
    this.scheduleSave();
  }

  backup(): string {
    return JSON.stringify(this.doc, null, 2);
  }

  /* ---- penyimpanan ---- */
  scheduleSave() {
    clearTimeout(this.saveTimer);
    this.setStatus("saving");
    this.saveTimer = setTimeout(() => this.flush(), 450);
  }
  flush() {
    clearTimeout(this.saveTimer);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.doc));
      this.setStatus("ok");
    } catch {
      this.setStatus("fail");
    }
  }

  private setStatus(s: SaveStatus) {
    clearTimeout(this.fadeTimer);
    if (s === "ok") this.fadeTimer = setTimeout(() => this.setStatus("idle"), 1600);
    if (this.status === s) return;
    this.status = s;
    this.statusListeners.forEach((l) => l());
  }
  private makeSnap(): Snapshot {
    const d = this.doc;
    return {
      title: d.title,
      owner: d.owner,
      since: d.since,
      cover: d.cover,
      font: d.font,
      ink: d.ink,
      paper: d.paper,
      size: d.size,
      sound: d.sound,
      pageCount: d.pages.length,
      rev: ++this.rev,
    };
  }
  private emit() {
    this.snap = this.makeSnap();
    this.listeners.forEach((l) => l());
  }
}
