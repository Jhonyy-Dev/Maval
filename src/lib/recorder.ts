/* Microphone recording for voice notes and the voice call. The audio is transcribed by Groq (Whisper) on the server. */
export const canRecord =
  typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

export interface Recording {
  /** Stop and keep the audio. */
  stop(): void;
  /** Stop and throw the audio away. */
  cancel(): void;
  /** The audio, or null when cancelled or nothing was said. */
  done: Promise<Blob | null>;
}

interface Options {
  maxMs?: number;
  /** Stop by itself after the person stops talking (for the call). */
  autoStop?: boolean;
  onLevel?: (level: number) => void;
}

const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];

export async function record({ maxMs = 90_000, autoStop = false, onLevel }: Options = {}): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32_000 } : undefined);
  const chunks: Blob[] = [];
  let cancelled = false, heard = false, raf = 0;
  let ctx: AudioContext | null = null;

  const stop = () => { if (rec.state !== 'inactive') rec.stop(); };
  const timer = window.setTimeout(stop, maxMs);
  const done = new Promise<Blob | null>((resolve) => {
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      ctx?.close().catch(() => {});
      const empty = cancelled || !chunks.length || (autoStop && !heard);
      resolve(empty ? null : new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' }));
    };
  });

  if (autoStop || onLevel) {
    ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Float32Array(an.fftSize);
    const t0 = performance.now();
    let quietSince = t0;
    const tick = () => {
      an.getFloatTimeDomainData(buf);
      let s = 0;
      for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
      const rms = Math.sqrt(s / buf.length), now = performance.now();
      onLevel?.(Math.min(1, rms * 9));
      if (rms > 0.025) { heard = true; quietSince = now; }
      if (autoStop) {
        if (heard && now - quietSince > 1200) return stop(); // finished talking
        if (!heard && now - t0 > 9000) { cancelled = true; return stop(); } // silence
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
  }
  rec.start(250);
  return { stop, cancel: () => { cancelled = true; stop(); }, done };
}

/*
 * The call's microphone: opened once and listening for the whole call.
 *  - utterance(): records what the person says next; waits as long as needed and ends ~0.9 s after they stop.
 *  - watch(cb): while the assistant thinks or speaks, calls cb the moment the person starts talking
 *    (to interrupt it) and starts recording right then, so the first words are kept.
 * The browser's echo cancellation removes most of the assistant's own voice; on top of that, while watching,
 * the trigger level rises with whatever the speakers leak into the mic.
 */
export class CallMic {
  onLevel?: (v: number) => void;
  /** True while the assistant's voice is playing: interrupting then needs a clearer voice (echo). */
  talking = false;
  private floor = 0.008; // room noise
  private echo = 0; // the assistant's voice leaking into the mic while watching
  private voiced = 0; // consecutive ticks above the trigger
  private iv = 0;
  private watcher: (() => void) | null = null;
  private cur: { rec: MediaRecorder; chunks: Blob[]; heard: boolean; quiet: number; t0: number; end: (b: Blob | null) => void } | null = null;
  private pending: Promise<Blob | null> | null = null;
  private readonly type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));

  private constructor(private stream: MediaStream, private ctx: AudioContext, an: AnalyserNode) {
    const buf = new Float32Array(an.fftSize);
    this.iv = window.setInterval(() => {
      an.getFloatTimeDomainData(buf);
      let s = 0;
      for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
      this.tick(Math.sqrt(s / buf.length));
    }, 40);
  }

  static async open(): Promise<CallMic> {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(an);
    return new CallMic(stream, ctx, an);
  }

  private tick(rms: number) {
    this.onLevel?.(Math.min(1, rms * 9));
    const speech = Math.max(0.02, this.floor * 3.2);
    const c = this.cur;
    if (c) {
      // Recording an utterance: note when they speak, stop after a pause.
      const now = performance.now();
      if (rms > speech) { this.voiced++; if (this.voiced >= 3) c.heard = true; c.quiet = now; } else this.voiced = 0;
      if (!c.heard && rms < speech) this.floor = this.floor * 0.97 + rms * 0.03;
      if (c.heard && now - c.quiet > 1100) this.finish(true);
      else if (now - c.t0 > 30_000) this.finish(true);
      else if (!c.heard && now - c.t0 > 15_000) this.restart(); // nothing said yet: keep listening, drop the silence
      return;
    }
    if (this.watcher) {
      // The assistant is thinking (silent) or talking: while it talks only a clear, sustained voice interrupts it.
      const trigger = this.talking ? Math.max(0.045, speech * 1.4, this.echo * 2.6) : speech;
      if (rms > trigger) this.voiced++;
      else { this.voiced = 0; if (this.talking) this.echo = this.echo * 0.95 + rms * 0.05; }
      if (this.voiced >= (this.talking ? 4 : 3)) { // ~160 / 120 ms
        const cb = this.watcher;
        this.watcher = null; this.voiced = 0;
        this.pending = this.begin(true);
        cb();
      }
      return;
    }
    if (rms < speech) this.floor = this.floor * 0.98 + rms * 0.02;
  }

  private begin(heard: boolean): Promise<Blob | null> {
    return new Promise((end) => {
      const rec = new MediaRecorder(this.stream, this.type ? { mimeType: this.type, audioBitsPerSecond: 32_000 } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const now = performance.now();
      this.cur = { rec, chunks, heard, quiet: now, t0: now, end };
      rec.start(250);
    });
  }

  private finish(keep: boolean) {
    const c = this.cur;
    if (!c) return;
    this.cur = null; this.voiced = 0;
    c.rec.onstop = () => c.end(keep && c.heard && c.chunks.length ? new Blob(c.chunks, { type: c.rec.mimeType || this.type || 'audio/webm' }) : null);
    if (c.rec.state !== 'inactive') c.rec.stop(); else c.rec.onstop(new Event('stop'));
  }

  private restart() {
    const c = this.cur;
    if (!c) return;
    c.rec.ondataavailable = null;
    c.rec.onstop = null;
    if (c.rec.state !== 'inactive') c.rec.stop();
    const end = c.end;
    this.cur = null;
    void this.begin(false).then(end);
  }

  /** What the person says next (null if cancelled). Continues a recording that an interruption started. */
  utterance(): Promise<Blob | null> {
    this.watcher = null;
    const p = this.pending ?? this.begin(false);
    this.pending = null;
    return p;
  }

  /** Stop the current utterance now and keep it ("done talking"). */
  stopUtterance() { const c = this.cur; if (c) { c.heard = c.heard || c.chunks.length > 0; this.finish(true); } }

  get recording() { return !!this.cur; }

  watch(cb: (() => void) | null) { this.watcher = cb; this.voiced = 0; this.echo = 0; }

  close() {
    clearInterval(this.iv);
    this.watcher = null;
    this.finish(false);
    this.pending = null;
    this.stream.getTracks().forEach((t) => t.stop());
    this.ctx.close().catch(() => {});
  }
}
