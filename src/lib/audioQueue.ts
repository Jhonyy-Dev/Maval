/* Plays MP3 pieces back to back as they arrive from the server, with no gap between them (Web Audio
   schedules each piece at the exact end of the previous one), and keeps them for replay. */
let shared: AudioContext | null = null;
function ctx() {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!shared) shared = new AC();
  if (shared.state === 'suspended') shared.resume().catch(() => {});
  return shared;
}
/** Call from a click or tap so the browser lets the assistant speak later. */
export function unlockAudio() { ctx(); }

export class AudioQueue {
  private parts: Blob[] = [];
  private chain: Promise<void> = Promise.resolve();
  private sources = new Set<AudioBufferSourceNode>();
  private endAt = 0;
  private started = false;
  private closed = false;
  private stopped = false;
  private pending = 0;
  private fallback: HTMLAudioElement | null = null;
  private finish!: () => void;
  /** Resolves when everything that arrived has been played (or the queue was stopped). */
  readonly ended = new Promise<void>((r) => (this.finish = r));
  onStart?: () => void;

  add(b64: string) {
    if (this.stopped) return;
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    this.parts.push(new Blob([bytes], { type: 'audio/mpeg' }));
    this.pending++;
    const c = ctx();
    // Decode as soon as it arrives, play strictly in arrival order.
    const decoded = c ? c.decodeAudioData(bytes.buffer.slice(0)).catch(() => null) : Promise.resolve(null);
    this.chain = this.chain.then(async () => {
      const buf = await decoded;
      if (this.stopped) return;
      if (buf && c) this.schedule(c, buf);
      else await this.playElement(new Blob([bytes], { type: 'audio/mpeg' }));
      this.pending--;
      this.check();
    });
  }

  private schedule(c: AudioContext, buf: AudioBuffer) {
    const src = c.createBufferSource();
    src.buffer = buf;
    src.connect(c.destination);
    const at = Math.max(c.currentTime + 0.02, this.endAt);
    src.start(at);
    this.endAt = at + buf.duration;
    this.sources.add(src);
    src.onended = () => { this.sources.delete(src); this.check(); };
    if (!this.started) { this.started = true; this.onStart?.(); }
  }

  /* Browsers without Web Audio: one <audio> element per piece. */
  private playElement(blob: Blob) {
    return new Promise<void>((res) => {
      const el = (this.fallback ??= new Audio());
      el.src = URL.createObjectURL(blob);
      el.onended = el.onerror = () => res();
      if (!this.started) { this.started = true; this.onStart?.(); }
      el.play().catch(() => res());
    });
  }

  private check() {
    if ((this.closed && this.pending === 0 && this.sources.size === 0) || this.stopped) this.finish();
  }

  /** No more pieces will come. */
  close() {
    this.closed = true;
    this.chain.then(() => this.check());
  }

  stop() {
    this.stopped = true;
    this.sources.forEach((s) => { try { s.stop(); } catch { /* already stopped */ } });
    this.sources.clear();
    this.fallback?.pause();
    this.finish();
  }

  get hasAudio() { return this.parts.length > 0; }

  /** All pieces as one file (MP3 frames join cleanly). */
  url() { return this.parts.length ? URL.createObjectURL(new Blob(this.parts, { type: 'audio/mpeg' })) : undefined; }
}
