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
