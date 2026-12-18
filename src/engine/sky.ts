/*
 * Hero engine: starfield, the Maval "M" seal as a 3D particle galaxy, the low-poly 3D plane and the dogfight game.
 * Plain canvas 2D, no libraries. The loop pauses when the hero is off screen or the tab is hidden.
 */
import { store, reducedMotion } from '../lib/store';
import { Points, STRIDE } from './points';

export interface SkyCallbacks {
  onHud(h: { score: number; wave: number; hp: number }): void;
  onOver(r: { score: number; best: number; isBest: boolean }): void;
  onMode(playing: boolean): void;
}

type V3 = [number, number, number];
type RGB = [number, number, number];
type Mode = 'idle' | 'play' | 'over';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const gauss = () => {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

/* Seal geometry, traced from the logo's construction drawing (875x736, centre 433,368, radius 265). */
const U = (x: number, y: number): [number, number] => [(x - 433) / 265, (y - 368) / 265];
const MP = [
  [[255, 557], [255, 172], [433, 315], [610, 172], [610, 557]],
  [[255, 222], [433, 365], [610, 222]],
  [[255, 267], [433, 410], [610, 267]],
  [[330, 607], [330, 232]], [[537, 607], [537, 232]],
  [[292, 527], [292, 295]], [[575, 527], [575, 295]],
  [[255, 557], [330, 497]], [[610, 557], [537, 497]],
  [[292, 527], [330, 497]], [[575, 527], [537, 497]],
].map((l) => l.map((p) => U(p[0], p[1])));
const GUIDE = [
  [[255, 30], [255, 706]], [[330, 30], [330, 706]], [[537, 30], [537, 706]], [[610, 30], [610, 706]],
  [[120, 104], [755, 104]], [[120, 628], [755, 628]],
  [[88, 126], [778, 606]], [[88, 606], [778, 126]], [[128, 118], [740, 640]], [[128, 640], [740, 118]],
].map((l) => l.map((p) => U(p[0], p[1])));
const SMALL = [[217, 142], [649, 142], [217, 590], [649, 590]].map((p) => U(p[0], p[1]));
const DZ = 0.11;

/* Low-poly plane: boxes [part, cx, cy, cz, w, h, d, spins] */
const BOXES: [string, number, number, number, number, number, number, number?][] = [
  ['body', 0, 0, 0, 58, 20, 20], ['nose', 33, 0, 0, 8, 22, 22], ['glass', 9, -13, 0, 13, 7, 14],
  ['skin', 1, -15, 0, 7, 8, 7], ['nose', 1, -19.5, 0, 8, 2, 8], ['wing', 4, 5, 0, 18, 4, 100],
  ['acc', -29, -11, 0, 9, 16, 4], ['acc', -29, -1, 0, 9, 3, 36], ['nose', 38.5, 0, 0, 3, 6, 6],
  ['prop', 39.5, 0, 0, 1.6, 42, 6, 1],
];
const FACES = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]];
type Palette = Record<string, RGB>;
const PLAYER: Palette = { body: [238, 238, 234], nose: [24, 24, 28], wing: [255, 178, 36], acc: [44, 44, 52], glass: [150, 195, 255], skin: [242, 198, 160], prop: [40, 40, 46] };
const RIVAL: Palette = { body: [116, 122, 134], nose: [229, 72, 77], wing: [229, 72, 77], acc: [70, 74, 84], glass: [150, 195, 255], skin: [230, 182, 142], prop: [30, 30, 34] };
const ACE: Palette = { body: [58, 60, 68], nose: [255, 120, 40], wing: [255, 120, 40], acc: [255, 178, 36], glass: [150, 195, 255], skin: [230, 182, 142], prop: [30, 30, 34] };
const VY = -0.5, VX = 0.32;
const LD = (() => { const v = [-0.35, -0.8, -0.5], l = Math.hypot(...v); return v.map((a) => a / l); })();

function rotXYZ(p: V3, roll: number, pitch: number, yaw: number): V3 {
  let [x, y, z] = p, c: number, s: number;
  c = Math.cos(roll); s = Math.sin(roll); [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(pitch); s = Math.sin(pitch); [x, y] = [x * c - y * s, x * s + y * c];
  c = Math.cos(yaw); s = Math.sin(yaw); [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(VY); s = Math.sin(VY); [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(VX); s = Math.sin(VX); [y, z] = [y * c - z * s, y * s + z * c];
  return [x, y, z];
}

function glowSprite(rgb: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, `rgba(${rgb},1)`);
  gr.addColorStop(0.18, `rgba(${rgb},.45)`);
  gr.addColorStop(0.5, `rgba(${rgb},.08)`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  return c;
}

interface Enemy { x: number; y: number; by: number; amp: number; ph: number; sp: number; hp: number; max: number; ft: number; r: number; prop: number; dead?: boolean }
interface Shot { x: number; y: number; vx: number; vy: number; l: number; dead?: boolean }
interface Spark { x: number; y: number; vx: number; vy: number; l: number; m: number; r: number; c: string }
interface Pop { x: number; y: number; l: number; s: string; big?: boolean }

const ALEVELS = 6;

export class Sky {
  private g: CanvasRenderingContext2D;
  private W = 0; private H = 0; private S = 1; private dpr = 1;
  private t = 0; private last = 0; private running = false; private vis = true; private scrollK = 0;
  private mx = 0; private my = 0; private pmx = 0; private pmy = 0; private over = false;
  private dark = true;
  private reduce = reducedMotion();
  private ro: ResizeObserver; private io: IntersectionObserver;
  private cleanup: (() => void)[] = [];

  /* particles: x,y,z,alpha,size,tint,phase */
  private pts = new Float32Array(0); private n = 0;
  private sx = new Float32Array(0); private sy = new Float32Array(0); private sb = new Uint8Array(0);
  private stars: HTMLCanvasElement | null = null;
  private bg: HTMLCanvasElement | null = null;
  /* GPU layer under the 2D canvas for the particle galaxy (2D fallback when WebGL is missing) */
  private glcv: HTMLCanvasElement | null = null; private pg: Points | null = null; private gbuf = new Float32Array(0);
  /* bucket sort of the particles by brightness, so each colour is filled in one pass */
  private order = new Uint32Array(0); private bpos = new Uint32Array(ALEVELS * 4 + 1);
  /* adaptive quality: resolution and particle count drop if this device cannot keep up */
  private dprCap = 1.5; private quality = 1; private slowT = 0; private sampleT = 0; private frames = 0;
  private twinkles: { x: number; y: number; p: number; r: number }[] = [];
  private glowW = glowSprite('255,236,200'); private glowA = glowSprite('255,178,36');
  private sry = 0; private srx = 0;

  private P = { x: 0, y: 0, tx: 0, ty: 0, inv: 0, hp: 3, tilt: 0, roll: 0, yaw: 0, prop: 0 };
  private mode: Mode = 'idle';
  private score = 0; private best = store.get('maval-best', 0); private wave = 1;
  private bul: Shot[] = []; private eb: Shot[] = []; private en: Enemy[] = [];
  private fx: Spark[] = []; private pops: Pop[] = []; private trail: Spark[] = [];
  private spawnT = 1; private fire = false; private fireT = 0; private shake = 0;
  private keys: Record<string, boolean> = {};
  private lastHud = '';
  private hudT = 0;

  constructor(
    private cv: HTMLCanvasElement,
    private hero: HTMLElement,
    private cb: SkyCallbacks,
    private readout: { hdg: HTMLElement | null; alt: HTMLElement | null },
  ) {
    this.g = cv.getContext('2d')!;
    const gc = document.createElement('canvas');
    gc.className = 'sky gl'; gc.setAttribute('aria-hidden', 'true');
    cv.parentElement?.insertBefore(gc, cv);
    this.pg = Points.create(gc);
    if (this.pg) this.glcv = gc; else gc.remove();
    this.ro = new ResizeObserver(() => { this.fit(); if (!this.running) this.frame(performance.now()); });
    this.ro.observe(hero);
    this.io = new IntersectionObserver((es) => { this.vis = es[0].isIntersecting; if (this.vis) this.kick(); }, { threshold: 0.02 });
    this.io.observe(hero);
    this.bind();
    this.fit();
    this.P.x = this.W * 0.6; this.P.y = this.H * 0.5;
    this.frame(performance.now());
    this.kick();
  }

  destroy() {
    this.running = false;
    this.ro.disconnect(); this.io.disconnect();
    this.cleanup.forEach((f) => f());
    this.glcv?.remove();
  }

  setDark(d: boolean) {
    if (d === this.dark && this.stars) return;
    this.dark = d;
    this.buildStars();
    if (!this.running) this.frame(performance.now());
  }

  /* ------------------------------------------------------------------ setup */
  private on<K extends keyof WindowEventMap>(el: Window, ev: K, fn: (e: WindowEventMap[K]) => void, opt?: AddEventListenerOptions): void;
  private on<K extends keyof HTMLElementEventMap>(el: HTMLElement, ev: K, fn: (e: HTMLElementEventMap[K]) => void, opt?: AddEventListenerOptions): void;
  private on(el: Window | HTMLElement, ev: string, fn: (e: Event) => void, opt?: AddEventListenerOptions) {
    el.addEventListener(ev, fn, opt);
    this.cleanup.push(() => el.removeEventListener(ev, fn, opt));
  }

  private bind() {
    const ptr = (e: PointerEvent) => { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    this.on(window, 'scroll', () => { this.scrollK = Math.min(1, scrollY / Math.max(1, this.H)); }, { passive: true });
    this.on(this.hero, 'pointermove', (e) => {
      [this.mx, this.my] = ptr(e); this.over = true;
      if (this.mode === 'play') {
        this.P.tx = this.mx - (e.pointerType === 'mouse' ? 90 : 40) * this.S;
        this.P.ty = this.my - (e.pointerType === 'mouse' ? 0 : 60) * this.S;
      }
    });
    this.on(this.hero, 'pointerleave', () => { this.over = false; });
    this.on(this.cv, 'pointerdown', (e) => {
      if (this.mode !== 'play') return;
      [this.mx, this.my] = ptr(e); this.over = true; this.fire = true; this.fireT = 0;
      try { this.cv.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });
    this.on(window, 'pointerup', () => { this.fire = false; });
    this.on(window, 'keydown', (e) => {
      if (this.mode === 'idle') return;
      const k = e.key;
      if (k === 'Escape') { this.stop(); return; }
      const tgt = e.target as HTMLElement | null;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'w', 'a', 's', 'd'].includes(k) && !tgt?.closest('input,textarea')) {
        e.preventDefault(); this.keys[k] = true;
        if (k === ' ') { this.fire = true; this.mx = -999; }
      }
    });
    this.on(window, 'keyup', (e) => { this.keys[e.key] = false; if (e.key === ' ') this.fire = false; });
    const vis = () => { if (!document.hidden) this.kick(); };
    document.addEventListener('visibilitychange', vis);
    this.cleanup.push(() => document.removeEventListener('visibilitychange', vis));
  }

  private fit() {
    const r = this.hero.getBoundingClientRect();
    const w = r.width, h = r.height;
    const changed = Math.abs(w - this.W) > 1 || Math.abs(h - this.H) > 1;
    this.W = w; this.H = h;
    this.dpr = Math.min(this.dprCap, devicePixelRatio || 1);
    this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr);
    if (this.glcv) { this.glcv.width = this.cv.width; this.glcv.height = this.cv.height; }
    this.S = Math.max(0.55, Math.min(1.25, Math.min(w / 1300, h / 760)));
    if (changed || !this.n) this.buildParticles();
    this.buildStars();
  }

  private buildParticles() {
    const mobile = this.W < 760;
    const k = (mobile ? 0.5 : 1) * this.quality;
    const out: number[] = [];
    const add = (x: number, y: number, z: number, a: number, size: number, tint: number) => out.push(x, y, z, a, size, tint, Math.random() * 6.28);
    const line = (a: [number, number], b: [number, number], z: number, spacing: number, sigma: number, alpha: number, tintP: number, size = 1) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(2, Math.round((len / spacing) * k));
      for (let i = 0; i < n; i++) {
        const u = Math.random();
        add(a[0] + (b[0] - a[0]) * u + gauss() * sigma, a[1] + (b[1] - a[1]) * u + gauss() * sigma, z + gauss() * sigma * 0.6,
          alpha * rnd(0.55, 1), Math.random() < 0.12 ? size * 1.7 : size, Math.random() < tintP ? 1 : 0);
      }
    };
    for (const l of MP) for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], b = l[i];
      line(a, b, -DZ, 0.0062, 0.0065, 1, 0.04, 1.7);     // front face, crisp
      line(a, b, -DZ, 0.02, 0.04, 0.5, 0.06);             // halo
      line(a, b, DZ, 0.013, 0.008, 0.75, 0.55);           // back face, amber-tinted
    }
    for (const l of MP) for (const p of l) for (let i = 0; i < 6 * k + 1; i++) {
      const u = Math.random();
      add(p[0] + gauss() * 0.004, p[1] + gauss() * 0.004, -DZ + 2 * DZ * u, 0.45, 1, 0);
    }
    for (const [a, b] of GUIDE) line(a, b, 0, 0.026, 0.0025, 0.3, 0);
    for (const c of SMALL) for (let i = 0; i < 46 * k; i++) {
      const a = Math.random() * 6.283;
      add(c[0] + Math.cos(a) * 0.143, c[1] + Math.sin(a) * 0.143, 0, 0.32, 1, 0);
    }
    for (const z of [-DZ * 0.6, DZ * 0.6]) for (let i = 0; i < 300 * k; i++) {
      const a = Math.random() * 6.283, r = 1 + gauss() * 0.006;
      add(Math.cos(a) * r, Math.sin(a) * r, z, 0.55, 1, z > 0 ? 0.6 : 0);
    }
    // nebula disk around the seal, densest at the core
    for (let i = 0; i < 1700 * k; i++) {
      const a = Math.random() * 6.283, r = Math.abs(gauss()) * 0.62 + Math.random() * 0.06;
      const arm = Math.sin(a * 2 + r * 5) * 0.06;
      add(Math.cos(a) * (r + arm), Math.sin(a) * (r + arm) * 0.94, gauss() * 0.06 * (1 - Math.min(1, r)),
        Math.max(0.12, 0.6 - r * 0.45) * rnd(0.4, 1), Math.random() < 0.05 ? 1.8 : 1, Math.random() < 0.08 ? 1 : 0);
    }
    for (let i = 0; i < 360 * k; i++) add(gauss() * 0.05, -0.01 + gauss() * 0.05, gauss() * 0.04, 1, Math.random() < 0.2 ? 1.6 : 1, 0);
    this.pts = Float32Array.from(out);
    this.n = out.length / 7;
    this.sx = new Float32Array(this.n); this.sy = new Float32Array(this.n); this.sb = new Uint8Array(this.n); this.order = new Uint32Array(this.n); this.gbuf = new Float32Array(this.n * STRIDE);
  }

  private buildStars() {
    const W = this.W + 48, H = this.H + 48;
    if (W < 10 || H < 10) return;
    const c = this.stars ?? document.createElement('canvas');
    c.width = Math.round(W * this.dpr); c.height = Math.round(H * this.dpr);
    const g = c.getContext('2d')!;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const count = Math.round((W * H) / 2600);
    const ink = this.dark ? '255,255,255' : '11,11,13';
    for (let i = 0; i < count; i++) {
      const x = Math.random() * W, y = Math.random() * H, big = Math.random() < 0.06;
      g.fillStyle = `rgba(${ink},${(this.dark ? 0.15 : 0.12) + Math.random() * (this.dark ? 0.55 : 0.3)})`;
      const s = big ? 1.6 : 0.6 + Math.random() * 0.8;
      g.fillRect(x, y, s, s);
      if (big && this.dark && Math.random() < 0.4) {
        g.fillStyle = `rgba(${ink},.18)`;
        g.fillRect(x - 3, y + 0.4, 7.6, 0.8); g.fillRect(x + 0.4, y - 3, 0.8, 7.6);
      }
    }
    this.stars = c;
    // Background colour and vignette, drawn once instead of every frame.
    const b = this.bg ?? document.createElement('canvas');
    b.width = Math.round(this.W * this.dpr); b.height = Math.round(this.H * this.dpr);
    const bg = b.getContext('2d')!;
    bg.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    bg.fillStyle = this.dark ? '#050506' : '#F3F2EE';
    bg.fillRect(0, 0, this.W, this.H);
    const vg = bg.createRadialGradient(this.W * 0.7, this.H * 0.45, 0, this.W * 0.7, this.H * 0.45, Math.max(this.W, this.H) * 0.8);
    vg.addColorStop(0, this.dark ? 'rgba(40,32,20,.35)' : 'rgba(255,255,255,.6)');
    vg.addColorStop(1, 'rgba(0,0,0,0)');
    bg.fillStyle = vg; bg.fillRect(0, 0, this.W, this.H);
    this.bg = b;
    if (this.glcv) {
      this.glcv.style.background = `radial-gradient(circle ${Math.round(Math.max(this.W, this.H) * 0.8)}px at ${Math.round(this.W * 0.7)}px ${Math.round(this.H * 0.45)}px, ${this.dark ? 'rgba(40,32,20,.35)' : 'rgba(255,255,255,.6)'}, rgba(0,0,0,0)), ${this.dark ? '#050506' : '#F3F2EE'}`;
    }
    this.twinkles = Array.from({ length: this.W < 760 ? 18 : 40 }, () => ({ x: Math.random(), y: Math.random(), p: Math.random() * 6.28, r: rnd(1, 2.2) }));
  }

  /* ------------------------------------------------------------------ game control */
  start() {
    if (scrollY > 10) scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    this.mode = 'play'; this.cb.onMode(true);
    const P = this.P;
    P.tx = P.x = Math.min(P.x || this.W * 0.3, this.W * 0.4); P.ty = P.y = P.y || this.H * 0.5;
    P.yaw = 0; P.hp = 3; P.inv = 1.2;
    this.score = 0; this.wave = 1; this.bul = []; this.eb = []; this.en = []; this.pops = []; this.spawnT = 1;
    this.lastHud = ''; this.hud();
    this.cv.focus({ preventScroll: true });
    this.kick();
  }

  stop() {
    this.mode = 'idle'; this.fire = false; this.en = []; this.eb = []; this.bul = [];
    this.cb.onMode(false);
    this.kick();
  }

  private endGame() {
    this.mode = 'over'; this.fire = false;
    const isBest = this.score > 0 && this.score > this.best;
    if (isBest) { this.best = this.score; store.set('maval-best', this.best); }
    const r = { score: this.score, best: this.best, isBest };
    setTimeout(() => { if (this.mode === 'over') this.cb.onOver(r); }, 700);
  }

  private hud() {
    const key = `${this.score}|${this.wave}|${this.P.hp}`;
    if (key === this.lastHud) return;
    this.lastHud = key;
    this.cb.onHud({ score: this.score, wave: this.wave, hp: this.P.hp });
  }

  /* ------------------------------------------------------------------ loop */
  private kick() {
    if (this.running) return;
    this.running = true; this.last = performance.now();
    const loop = (ts: number) => {
      if (!this.running) return;
      this.frame(ts);
      if (this.vis && !document.hidden && (this.mode !== 'idle' || !this.reduce)) requestAnimationFrame(loop);
      else this.running = false;
    };
    requestAnimationFrame(loop);
  }

  private frame(ts: number) {
    const raw = (ts - this.last) / 1000;
    const dt = Math.min(0.033, Math.max(0, raw)); this.last = ts;
    this.adapt(raw);
    this.pmx += (this.mx - this.pmx) * 0.08; this.pmy += (this.my - this.pmy) * 0.08;
    this.update(dt);
    this.draw();
    if ((this.hudT += dt) > 0.2) {
      this.hudT = 0;
      if (this.readout.hdg) this.readout.hdg.textContent = String(Math.round((((this.sry * 57.3) % 360) + 360 + 72) % 360)).padStart(3, '0') + '°';
      if (this.readout.alt) this.readout.alt.textContent = Math.round(3200 + (this.H / 2 - this.P.y) * 4).toLocaleString('en-US');
    }
  }

  /* Every 2 s of animation: if frames took longer than ~24 ms on average (under ~40 fps),
     lower the canvas resolution, then the particle count. Never goes back up, so it cannot flicker. */
  private adapt(raw: number) {
    if (raw <= 0 || raw > 0.25 || document.hidden) return;
    this.sampleT += raw; this.frames++;
    if (raw > 0.024) this.slowT += raw;
    if (this.sampleT < 2) return;
    const slow = this.slowT / this.sampleT > 0.5;
    this.sampleT = 0; this.slowT = 0; this.frames = 0;
    if (!slow) return;
    if (this.dprCap > 1 && (devicePixelRatio || 1) > 1) { this.dprCap = Math.max(1, this.dprCap - 0.25); this.fit(); }
    else if (this.quality > 0.5) { this.quality -= 0.25; this.buildParticles(); }
  }

  private gpu() { return !!this.pg && !this.pg.lost; }

  private shoot() {
    const S = this.S, P = this.P;
    const nx = P.x + 60 * S, ny = P.y + 4 * S;
    let dx = 1, dy = 0;
    if (this.mx > nx + 10 * S) { dx = this.mx - nx; dy = this.my - ny; const l = Math.hypot(dx, dy); dx /= l; dy /= l; }
    const sp = 900 * S;
    this.bul.push({ x: nx, y: ny, vx: dx * sp, vy: dy * sp, l: 1.3 });
  }

  private spawn() {
    const S = this.S;
    const y = rnd(110 * S, this.H - 140 * S), tough = this.wave > 2 && Math.random() < 0.3;
    this.en.push({ x: this.W + 80 * S, y, by: y, amp: rnd(14, 60) * S, ph: rnd(0, 6), sp: (120 + this.wave * 18 + rnd(0, 70)) * S, hp: tough ? 2 : 1, max: tough ? 2 : 1, ft: rnd(1, 2.6), r: 44 * S, prop: rnd(0, 6) });
  }

  private burst(x: number, y: number, n: number, cols: string[]) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.28), v = rnd(80, 360) * this.S;
      this.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: rnd(0.45, 1.1), m: 1.1, r: rnd(1.2, 3.4) * this.S, c: cols[i % cols.length] });
    }
  }

  private hit() {
    const P = this.P;
    P.hp--; P.inv = 1.5; this.shake = 0.4;
    this.burst(P.x, P.y, 26, ['#fff', '#FFB224', '#F0565B']);
    this.hud();
    if (P.hp <= 0) { this.burst(P.x, P.y, 70, ['#FFB224', '#FF7828', '#fff', '#F0565B']); this.endGame(); }
  }

  private update(dt: number) {
    const S = this.S, P = this.P, W = this.W, H = this.H;
    this.t += dt; P.prop += dt * 42;
    for (const f of this.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 120 * S * dt; f.vx *= 0.975; f.vy *= 0.975; f.l -= dt; }
    this.fx = this.fx.filter((f) => f.l > 0);
    for (const p of this.pops) { p.y -= 46 * S * dt; p.l -= dt; }
    this.pops = this.pops.filter((p) => p.l > 0);
    if (this.shake > 0) this.shake -= dt;
    for (const p of this.trail) { p.x += p.vx * dt; p.y += p.vy * dt; p.l -= dt; }
    this.trail = this.trail.filter((p) => p.l > 0);

    if (this.mode === 'idle') {
      const big = W > 760, ax = big ? W * 0.7 : W * 0.5, ay = big ? H * 0.5 : H * 0.2, rx = big ? W * 0.2 : W * 0.3, ry = big ? H * 0.1 : H * 0.05;
      const nx = ax + Math.cos(this.t * 0.42) * rx, ny = ay + Math.sin(this.t * 0.84) * ry;
      const vx = nx - P.x, vy = ny - P.y; P.x = nx; P.y = ny;
      const ty = vx < 0 ? Math.PI : 0; P.yaw += (ty - P.yaw) * Math.min(1, dt * 2.2);
      P.roll = Math.sin(P.yaw) * 0.9;
      P.tilt += ((vx < 0 ? -1 : 1) * Math.max(-0.4, Math.min(0.4, (vy / Math.max(0.001, dt)) * 0.004)) - P.tilt) * Math.min(1, dt * 3);
    } else if (this.mode === 'play') {
      const kv = 420 * S * dt, k = this.keys;
      if (k.ArrowUp || k.w) P.ty -= kv; if (k.ArrowDown || k.s) P.ty += kv; if (k.ArrowLeft || k.a) P.tx -= kv; if (k.ArrowRight || k.d) P.tx += kv;
      P.tx = Math.max(60 * S, Math.min(W * 0.72, P.tx)); P.ty = Math.max(100 * S, Math.min(H - 70 * S, P.ty));
      const py = P.y;
      P.x += (P.tx - P.x) * Math.min(1, dt * 7); P.y += (P.ty - P.y) * Math.min(1, dt * 7);
      P.yaw += (0 - P.yaw) * Math.min(1, dt * 6);
      const vy = (P.y - py) / Math.max(0.001, dt);
      P.tilt += (Math.max(-0.5, Math.min(0.5, (-vy * 0.0016) / S)) - P.tilt) * Math.min(1, dt * 8);
      P.roll += (Math.max(-0.6, Math.min(0.6, (vy * 0.0022) / S)) - P.roll) * Math.min(1, dt * 8);
      if (P.inv > 0) P.inv -= dt;
      this.fireT -= dt; if (this.fire && this.fireT <= 0) { this.shoot(); this.fireT = 0.14; }
      this.spawnT -= dt; if (this.spawnT <= 0) { this.spawn(); this.spawnT = Math.max(0.45, 1.5 - this.wave * 0.14) * rnd(0.6, 1.3); }
      for (const e of this.en) {
        e.x -= e.sp * dt; e.y = e.by + Math.sin(this.t * 2 + e.ph) * e.amp; e.prop += dt * 40;
        if (this.wave >= 2) {
          e.ft -= dt;
          if (e.ft <= 0 && e.x < W - 40 * S && e.x > P.x + 80 * S) {
            const dx = P.x - e.x, dy = P.y - e.y, l = Math.hypot(dx, dy), v = 300 * S;
            this.eb.push({ x: e.x - 40 * S, y: e.y, vx: (dx / l) * v, vy: (dy / l) * v, l: 9 });
            e.ft = Math.max(0.9, rnd(1.6, 3.2) - this.wave * 0.12);
          }
        }
        if (P.inv <= 0 && Math.hypot(e.x - P.x, e.y - P.y) < e.r + 24 * S) { e.dead = true; this.burst(e.x, e.y, 30, ['#FF7828', '#8A8F9A', '#fff']); this.hit(); }
      }
      for (const b of this.bul) {
        b.x += b.vx * dt; b.y += b.vy * dt; b.l -= dt;
        for (const e of this.en) {
          if (!e.dead && Math.hypot(b.x - e.x, b.y - e.y) < e.r + 6 * S) {
            b.l = 0; e.hp--;
            if (e.hp <= 0) {
              e.dead = true;
              const pts = e.max > 1 ? 250 : 100;
              this.score += pts;
              this.pops.push({ x: e.x, y: e.y - 20 * S, l: 0.9, s: '+' + pts });
              this.burst(e.x, e.y, 40, e.max > 1 ? ['#FF7828', '#FFB224', '#fff', '#5A5D66'] : ['#F0565B', '#8A8F9A', '#fff', '#FFB224']);
              this.shake = Math.max(this.shake, 0.14);
            } else this.burst(b.x, b.y, 10, ['#fff', '#FFB224']);
            break;
          }
        }
      }
      for (const b of this.eb) { b.x += b.vx * dt; b.y += b.vy * dt; if (P.inv <= 0 && Math.hypot(b.x - P.x, b.y - P.y) < 20 * S) { b.dead = true; this.hit(); } }
      this.en = this.en.filter((e) => !e.dead && e.x > -120 * S);
      this.bul = this.bul.filter((b) => b.l > 0 && b.x < W + 30 && b.x > -30 && b.y > -30 && b.y < H + 30);
      this.eb = this.eb.filter((b) => !b.dead && b.x > -30 && b.y > -30 && b.y < H + 30);
      const nw = 1 + Math.floor(this.score / 1000);
      if (nw !== this.wave) { this.wave = nw; this.pops.push({ x: W / 2, y: H * 0.3, l: 1.6, s: 'Wave ' + this.wave, big: true }); }
      this.hud();
    }
    if (this.mode !== 'over') {
      const back = Math.cos(P.yaw);
      for (let i = 0; i < 2; i++) this.trail.push({ x: P.x - 40 * S * back + rnd(-3, 3) * S, y: P.y + 2 * S + rnd(-3, 3) * S, vx: -back * rnd(30, 90) * S, vy: rnd(-12, 12) * S, l: rnd(0.6, 1.3), m: 1.3, r: rnd(0.8, 2) * S, c: '' });
    }
  }

  /* ------------------------------------------------------------------ drawing */
  private seal(alpha: number) {
    const g = this.g, W = this.W, H = this.H, big = W > 760;
    const cx = big ? W * 0.7 : W * 0.5, cy = big ? H * 0.46 : H * 0.34;
    const R = big ? Math.min(H * 0.42, W * 0.26) : Math.min(W * 0.42, H * 0.26);
    const playing = this.mode === 'play';
    const tr = 0.35 * Math.sin(this.t * 0.25) + (this.over && !playing ? (this.pmx / W - 0.5) * 0.9 : 0) + this.scrollK * 1.4;
    const tx = 0.12 * Math.sin(this.t * 0.31) + (this.over && !playing ? (this.pmy / H - 0.5) * -0.5 : 0);
    this.sry += (tr - this.sry) * 0.05; this.srx += (tx - this.srx) * 0.05;
    const gpu = this.gpu();
    if (alpha <= 0.01) { if (gpu) this.pg!.clear(); return; }
    const cyR = Math.cos(this.sry), syR = Math.sin(this.sry), cxR = Math.cos(this.srx), sxR = Math.sin(this.srx);
    const pts = this.pts, n = this.n, sx = this.sx, sy = this.sy, sb = this.sb, t = this.t;

    // glow behind the core
    if (this.dark) {
      g.globalCompositeOperation = 'lighter';
      const coreY = cy - 0.01 * R;
      g.globalAlpha = 0.22 * alpha; g.drawImage(this.glowA, cx - R * 1.3, coreY - R * 1.3, R * 2.6, R * 2.6);
      g.globalAlpha = 0.42 * alpha; g.drawImage(this.glowW, cx - R * 0.42, coreY - R * 0.42, R * 0.84, R * 0.84);
      g.globalAlpha = 1;
    }
    const base = Math.max(0.8, R / 300);
    if (gpu) {
      // One pass: project every particle and hand the batch to the GPU.
      const gb = this.gbuf, d = this.dark, amul = alpha * (d ? 0.95 : 0.7);
      const wr = d ? 1 : 0.043, wg = d ? 0.98 : 0.043, wb = d ? 0.94 : 0.051, ar = d ? 1 : 0.78, ag = d ? 0.7 : 0.47, ab = d ? 0.14 : 0;
      for (let i = 0; i < n; i++) {
        const o = i * 7, q = i * STRIDE;
        const x = pts[o], y = pts[o + 1], z = pts[o + 2];
        const X = x * cyR + z * syR, Z0 = -x * syR + z * cyR;
        const Y = y * cxR - Z0 * sxR, Z = y * sxR + Z0 * cxR;
        const k = 3.6 / (3.6 + Z);
        const tw = 0.78 + 0.22 * Math.sin(t * 1.4 + pts[o + 6]);
        let a = pts[o + 3] * tw * (1 - Z * 0.9) + 0.08;
        if (a < 0) a = 0; else if (a > 1) a = 1;
        const tint = pts[o + 5];
        gb[q] = cx + X * k * R; gb[q + 1] = cy + Y * k * R; gb[q + 2] = (pts[o + 4] > 1.3 ? 1.9 : 1.05) * base;
        gb[q + 3] = tint ? ar : wr; gb[q + 4] = tint ? ag : wg; gb[q + 5] = tint ? ab : wb; gb[q + 6] = a * amul;
      }
      this.pg!.draw(gb, n, W, H, this.dpr, d);
      return;
    }
    for (let i = 0; i < n; i++) {
      const o = i * 7;
      const x = pts[o], y = pts[o + 1], z = pts[o + 2];
      const X = x * cyR + z * syR, Z0 = -x * syR + z * cyR;
      const Y = y * cxR - Z0 * sxR, Z = y * sxR + Z0 * cxR;
      const k = 3.6 / (3.6 + Z);
      sx[i] = cx + X * k * R; sy[i] = cy + Y * k * R;
      const tw = 0.78 + 0.22 * Math.sin(t * 1.4 + pts[o + 6]);
      const a = pts[o + 3] * tw * (1 - Z * 0.9);
      let lvl = Math.floor(a * ALEVELS);
      if (lvl < 0) lvl = 0; else if (lvl >= ALEVELS) lvl = ALEVELS - 1;
      sb[i] = lvl * 4 + (pts[o + 5] ? 2 : 0) + (pts[o + 4] > 1.3 ? 1 : 0);
    }
    const white = this.dark ? '255,250,240' : '11,11,13';
    const amber = this.dark ? '255,178,36' : '200,120,0';
    g.globalCompositeOperation = this.dark ? 'lighter' : 'source-over';
    const NB = ALEVELS * 4, pos = this.bpos, order = this.order;
    pos.fill(0);
    for (let i = 0; i < n; i++) pos[sb[i] + 1]++;
    for (let b = 1; b <= NB; b++) pos[b] += pos[b - 1];
    const fillAt = pos.slice(0, NB);
    for (let i = 0; i < n; i++) order[fillAt[sb[i]]++] = i;
    for (let b = 0; b < NB; b++) {
      const lvl = b >> 2, tint = b & 2, bigP = b & 1;
      const s = (bigP ? 1.9 : 1.05) * base, h = s / 2;
      const from = pos[b], to = pos[b + 1];
      if (from === to) continue;
      g.beginPath();
      for (let j = from; j < to; j++) { const i = order[j]; g.rect(sx[i] - h, sy[i] - h, s, s); }
      const a = ((lvl + 1) / ALEVELS) * alpha * (this.dark ? 0.95 : 0.7);
      g.fillStyle = `rgba(${tint ? amber : white},${a})`;
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }

  private plane3d(px: number, py: number, sc: number, col: Palette, roll: number, pitch: number, yaw: number, prop: number) {
    const g = this.g;
    const polys: [number, V3[], string][] = [];
    for (const b of BOXES) {
      const [k, cx, cy, cz, w, h, d, spin] = b;
      const hx = w / 2, hy = h / 2, hz = d / 2, vs: V3[] = [];
      for (let i = 0; i < 8; i++) {
        let x = i & 1 ? hx : -hx, y = i & 2 ? hy : -hy, z = i & 4 ? hz : -hz;
        if (spin) { const c = Math.cos(prop), s = Math.sin(prop); [y, z] = [y * c - z * s, y * s + z * c]; }
        vs.push(rotXYZ([cx + x, cy + y, cz + z], roll, pitch, yaw));
      }
      const bc = rotXYZ([cx, cy, cz], roll, pitch, yaw);
      for (const f of FACES) {
        const q = f.map((i) => vs[i]);
        const fc: V3 = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2, (q[0][2] + q[2][2]) / 2];
        let nx = fc[0] - bc[0], ny = fc[1] - bc[1], nz = fc[2] - bc[2];
        const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        if (nz > 0.02 && !spin) continue;
        const br = 0.5 + 0.55 * Math.max(0, nx * LD[0] + ny * LD[1] + nz * LD[2]);
        const c = col[k].map((v) => Math.min(255, Math.round(v * br)));
        polys.push([fc[2], q, `rgb(${c[0]},${c[1]},${c[2]})`]);
      }
    }
    polys.sort((a, b) => b[0] - a[0]);
    g.lineWidth = 0.6;
    for (const [, q, c] of polys) {
      g.beginPath();
      q.forEach((v, i) => { const X = px + v[0] * sc, Y = py + v[1] * sc; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); });
      g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = c; g.stroke();
    }
  }

  private draw() {
    const g = this.g, S = this.S, W = this.W, H = this.H, P = this.P, dark = this.dark;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalCompositeOperation = 'source-over';
    if (this.shake > 0) g.translate(rnd(-6, 6) * S * this.shake * 2.5, rnd(-6, 6) * S * this.shake * 2.5);
    if (this.gpu()) g.clearRect(-20, -20, W + 40, H + 40); // background is the CSS of the GPU layer below
    else {
      if (this.shake > 0 || !this.bg) { g.fillStyle = dark ? '#050506' : '#F3F2EE'; g.fillRect(-20, -20, W + 40, H + 40); }
      // background colour + deep vignette (pre-rendered) so the copy stays readable
      if (this.bg) g.drawImage(this.bg, 0, 0, W, H);
    }
    if (this.stars) {
      const ox = -24 - ((this.pmx / Math.max(1, W)) - 0.5) * 20, oy = -24 - ((this.pmy / Math.max(1, H)) - 0.5) * 14;
      g.drawImage(this.stars, ox, oy - this.scrollK * 30, W + 48, H + 48);
    }
    const ink = dark ? '255,255,255' : '11,11,13';
    for (const s of this.twinkles) {
      const a = Math.max(0, Math.sin(this.t * 1.2 + s.p)) * (dark ? 0.9 : 0.35);
      if (a < 0.05) continue;
      g.fillStyle = `rgba(${ink},${a})`;
      g.fillRect(s.x * W, s.y * H, s.r, s.r);
    }

    const sealA = this.mode === 'play' || this.mode === 'over' ? 0.35 : Math.max(0, 1 - this.scrollK * 1.2);
    this.seal(sealA);

    // exhaust particles
    g.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    for (const p of this.trail) {
      g.fillStyle = `rgba(${dark ? '255,236,200' : '11,11,13'},${(p.l / p.m) * (dark ? 0.55 : 0.35)})`;
      g.fillRect(p.x, p.y, p.r, p.r);
    }
    g.globalCompositeOperation = 'source-over';

    for (const b of this.eb) {
      g.fillStyle = '#F0565B'; g.beginPath(); g.arc(b.x, b.y, 5.5 * S, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x, b.y, 2.2 * S, 0, 7); g.fill();
    }
    for (const e of this.en) {
      this.plane3d(e.x, e.y, 1.15 * S, e.max > 1 ? ACE : RIVAL, Math.sin(this.t * 2 + e.ph) * 0.25, Math.cos(this.t * 2 + e.ph) * 0.12, Math.PI, e.prop);
      if (e.max > 1 && e.hp < e.max) { g.fillStyle = '#F0565B'; g.fillRect(e.x - 18 * S, e.y - 40 * S, 36 * S * (e.hp / e.max), 4 * S); }
    }
    for (const b of this.bul) {
      g.save(); g.translate(b.x, b.y); g.rotate(Math.atan2(b.vy, b.vx));
      g.fillStyle = '#FFB224'; g.beginPath(); g.roundRect(-11 * S, -2.4 * S, 22 * S, 4.8 * S, 2.4 * S); g.fill();
      g.fillStyle = '#fff'; g.fillRect(3 * S, -1.2 * S, 7 * S, 2.4 * S);
      g.restore();
    }
    if (this.mode !== 'over' && !(P.inv > 0 && this.mode === 'play' && Math.floor(this.t * 18) % 2)) {
      this.plane3d(P.x, P.y, 1.4 * S, PLAYER, P.roll, P.tilt, P.yaw, P.prop);
    }
    g.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    for (const f of this.fx) {
      g.globalAlpha = Math.max(0, f.l / f.m);
      g.fillStyle = f.c;
      g.fillRect(f.x - f.r / 2, f.y - f.r / 2, f.r, f.r);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    for (const p of this.pops) {
      g.globalAlpha = Math.min(1, p.l * 2);
      g.fillStyle = dark ? '#F2F2EF' : '#0B0B0D';
      g.font = `800 ${(p.big ? 30 : 17) * S}px Archivo, sans-serif`;
      g.textAlign = 'center'; g.fillText(p.s, p.x, p.y);
    }
    g.globalAlpha = 1;
    if (this.mode === 'play' && this.over && this.mx > 0) {
      const mx = this.mx, my = this.my;
      g.strokeStyle = '#FFB224'; g.lineWidth = 2; g.beginPath();
      g.arc(mx, my, 13 * S, 0, 7);
      g.moveTo(mx - 22 * S, my); g.lineTo(mx - 8 * S, my); g.moveTo(mx + 8 * S, my); g.lineTo(mx + 22 * S, my);
      g.moveTo(mx, my - 22 * S); g.lineTo(mx, my - 8 * S); g.moveTo(mx, my + 8 * S); g.lineTo(mx, my + 22 * S);
      g.stroke();
    }
  }
}
