/** Suara balik halaman, disintesis dengan Web Audio (tanpa file audio). */
let ctx: AudioContext | null = null;
let buf: AudioBuffer | null = null;
let master: GainNode | null = null;
let last = 0;
let enabled = true;

function ensure(): boolean {
  if (ctx) return true;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return false;
  try {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    const len = Math.floor(ctx.sampleRate * 1.5);
    buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return true;
  } catch {
    ctx = null;
    return false;
  }
}

function source(): AudioBufferSourceNode {
  const s = ctx!.createBufferSource();
  s.buffer = buf;
  return s;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const sfx = {
  setEnabled(v: boolean) {
    enabled = v;
  },
  /** Panggil dari gestur pengguna agar browser mengizinkan audio. */
  unlock() {
    if (ensure() && ctx!.state === "suspended") ctx!.resume().catch(() => {});
  },
  flip(ms: number) {
    if (!enabled || !ensure() || ctx!.state !== "running") return;
    const c = ctx!;
    const t = c.currentTime;
    if (t - last < 0.05) return;
    last = t;
    const dur = clamp((ms / 1000) * 0.62, 0.22, 0.6);
    const s = source();
    s.playbackRate.value = 0.9 + Math.random() * 0.25;
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(900, t);
    bp.frequency.exponentialRampToValueAtTime(3200, t + dur * 0.45);
    bp.frequency.exponentialRampToValueAtTime(1500, t + dur);
    const hp = c.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 380;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + dur * 0.22);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bp);
    bp.connect(hp);
    hp.connect(g);
    g.connect(master!);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  },
  thud() {
    if (!enabled || !ensure() || ctx!.state !== "running") return;
    const c = ctx!;
    const t = c.currentTime;
    const s = source();
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 260;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.55, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    s.connect(lp);
    lp.connect(g);
    g.connect(master!);
    s.start(t, Math.random() * 0.5);
    s.stop(t + 0.15);
  },
};
