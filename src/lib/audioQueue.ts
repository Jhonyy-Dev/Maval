/* Plays MP3 sentences one after another as they arrive from the server, and keeps them for replay. */
export class AudioQueue {
  private el = new Audio();
  private queue: string[] = [];
  private parts: Blob[] = [];
  private playing = false;
  private closed = false;
  private stopped = false;
  private finish!: () => void;
  /** Resolves when everything that arrived has been played (or the queue was stopped). */
  readonly ended = new Promise<void>((r) => (this.finish = r));
  onStart?: () => void;

  constructor() {
    this.el.onended = () => this.next();
    this.el.onerror = () => this.next();
  }

  add(b64: string) {
    if (this.stopped) return;
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: 'audio/mpeg' });
    this.parts.push(blob);
    this.queue.push(URL.createObjectURL(blob));
    if (!this.playing) this.next();
  }

  /** No more sentences will come. */
  close() {
    this.closed = true;
    if (!this.playing) this.done();
  }

  stop() {
    this.stopped = true;
    this.el.pause();
    this.queue = [];
    this.done();
  }

  get hasAudio() { return this.parts.length > 0; }

  /** All sentences as one file (MP3 frames join cleanly). */
  url() { return this.parts.length ? URL.createObjectURL(new Blob(this.parts, { type: 'audio/mpeg' })) : undefined; }

  private next() {
    const u = this.queue.shift();
    if (!u || this.stopped) { this.playing = false; if (this.closed || this.stopped) this.done(); return; }
    if (!this.playing) this.onStart?.();
    this.playing = true;
    this.el.src = u;
    this.el.play().catch(() => this.next());
  }

  private done() { this.playing = false; this.finish(); }
}
