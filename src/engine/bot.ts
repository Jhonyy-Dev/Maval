/*
 * The assistant's face: a low-poly 3D robot head (icosphere + amber ear pods + antenna) rendered on canvas 2D.
 * It follows the pointer, blinks, smiles when idle and animates its mouth while it talks.
 * All mounted views share one ~30 fps loop that sleeps when nothing is visible or the tab is hidden.
 */
type V3 = [number, number, number];
type RGB = [number, number, number];
export type BotState = 'idle' | 'talk' | 'listen' | 'think';

const SHELL: RGB = [234, 234, 238];
const VISOR: RGB = [16, 16, 20];
const AMBER: RGB = [255, 178, 36];

function icosphere(level: number) {
  const t = (1 + Math.sqrt(5)) / 2;
  let verts: V3[] = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const norm = (v: V3): V3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
  verts = verts.map(norm);
  for (let s = 0; s < level; s++) {
    const cache = new Map<string, number>();
    const mid = (a: number, b: number) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      const hit = cache.get(key);
      if (hit !== undefined) return hit;
      const va = verts[a], vb = verts[b];
      verts.push(norm([(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2]));
      cache.set(key, verts.length - 1);
      return verts.length - 1;
    };
    const next: number[][] = [];
    for (const [a, b, c] of faces) {
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }
  return { verts, faces };
}

const SCALE: V3 = [1, 0.9, 0.95];
const ico = icosphere(2);
/* head triangles with their base colour (visor band on the front) */
const HEAD = ico.faces.map((f) => {
  const v = f.map((i) => [ico.verts[i][0] * SCALE[0], ico.verts[i][1] * SCALE[1], ico.verts[i][2] * SCALE[2]] as V3);
  const c = [(v[0][0] + v[1][0] + v[2][0]) / 3, (v[0][1] + v[1][1] + v[2][1]) / 3, (v[0][2] + v[1][2] + v[2][2]) / 3];
  const visor = c[2] < -0.3 && c[1] > -0.42 && c[1] < 0.42 && Math.abs(c[0]) < 0.8;
  return { v, col: visor ? VISOR : SHELL, gloss: visor };
});
function box(cx: number, cy: number, cz: number, w: number, h: number, d: number, col: RGB) {
  const hx = w / 2, hy = h / 2, hz = d / 2;
  const p = (i: number): V3 => [cx + (i & 1 ? hx : -hx), cy + (i & 2 ? hy : -hy), cz + (i & 4 ? hz : -hz)];
  return [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]].map((f) => ({ v: f.map(p), col, gloss: false, center: [cx, cy, cz] as V3 }));
}
const PARTS = [
  ...box(-1.02, 0.02, 0, 0.18, 0.46, 0.46, AMBER), ...box(1.02, 0.02, 0, 0.18, 0.46, 0.46, AMBER),
  ...box(-1.13, 0.02, 0, 0.06, 0.3, 0.3, [40, 40, 46]), ...box(1.13, 0.02, 0, 0.06, 0.3, 0.3, [40, 40, 46]),
  ...box(0, -1.02, 0, 0.06, 0.32, 0.06, [60, 60, 68]),
];
const onFace = (x: number, y: number): V3 => {
  const z = -Math.sqrt(Math.max(0, 1 - x * x - y * y));
  return [x * SCALE[0], y * SCALE[1], z * SCALE[2] - 0.01];
};
const EYES = [onFace(-0.34, -0.06), onFace(0.34, -0.06)];
const SMILE = [onFace(-0.2, 0.2), onFace(0, 0.29), onFace(0.2, 0.2)];
const MOUTH = onFace(0, 0.25);
const ANT_TIP: V3 = [0, -1.22, 0];
const L = (() => { const v = [-0.45, -0.7, -0.6], l = Math.hypot(...v); return v.map((a) => a / l) as V3; })();

interface View { cv: HTMLCanvasElement; g: CanvasRenderingContext2D; size: number; state: BotState; level: number; seed: number }
const views = new Set<View>();
let px = innerWidth / 2, py = innerHeight / 3, running = false, lastDraw = 0;
const t0 = performance.now();

addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; }, { passive: true });

function rot(p: V3, yaw: number, pitch: number, roll: number): V3 {
  let [x, y, z] = p, c = Math.cos(roll), s = Math.sin(roll);
  [x, y] = [x * c - y * s, x * s + y * c];
  c = Math.cos(yaw); s = Math.sin(yaw); [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(pitch); s = Math.sin(pitch); [y, z] = [y * c - z * s, y * s + z * c];
  return [x, y, z];
}

function draw(v: View, now: number) {
  const { cv, g } = v;
  const r = cv.getBoundingClientRect();
  if (!r.width) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const t = (now - t0) / 1000 + v.seed;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, r.width, r.height);
  const cx = r.width / 2, cy = r.height / 2 + r.height * 0.06, R = r.width * 0.33;
  // look toward the pointer
  const dx = (px - (r.left + cx)) / Math.max(200, innerWidth * 0.5), dy = (py - (r.top + cy)) / Math.max(200, innerHeight * 0.5);
  const yaw = -Math.max(-0.7, Math.min(0.7, dx * 0.9)) + Math.sin(t * 0.7) * 0.08;
  const pitch = Math.max(-0.45, Math.min(0.45, dy * 0.6)) + Math.sin(t * 1.1) * 0.04 + (v.state === 'think' ? -0.15 : 0);
  const roll = Math.sin(t * 0.9) * 0.05 + (v.state === 'listen' ? 0.12 : 0);
  const bob = Math.sin(t * 2) * R * 0.03;
  const P = (p: V3) => { const q = rot(p, yaw, pitch, roll); const k = 4 / (4 + q[2]); return [cx + q[0] * k * R, cy + bob + q[1] * k * R, q[2]] as V3; };

  type Poly = { z: number; pts: V3[]; fill: string };
  const polys: Poly[] = [];
  const shade = (col: RGB, n: V3, gloss: boolean) => {
    const d = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
    const br = 0.38 + 0.72 * d;
    const spec = gloss ? Math.pow(d, 14) * 120 : 0;
    return `rgb(${Math.min(255, col[0] * br + spec)},${Math.min(255, col[1] * br + spec)},${Math.min(255, col[2] * br + spec)})`;
  };
  for (const f of HEAD) {
    const q = f.v.map((p) => rot(p, yaw, pitch, roll));
    const c: V3 = [(q[0][0] + q[1][0] + q[2][0]) / 3, (q[0][1] + q[1][1] + q[2][1]) / 3, (q[0][2] + q[1][2] + q[2][2]) / 3];
    const l = Math.hypot(...c);
    const n: V3 = [c[0] / l, c[1] / l, c[2] / l];
    if (n[2] > 0.15) continue;
    polys.push({ z: c[2], pts: f.v.map(P), fill: shade(f.col, n, f.gloss) });
  }
  for (const f of PARTS) {
    const q = f.v.map((p) => rot(p, yaw, pitch, roll));
    const bc = rot(f.center, yaw, pitch, roll);
    const c: V3 = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2, (q[0][2] + q[2][2]) / 2];
    let n: V3 = [c[0] - bc[0], c[1] - bc[1], c[2] - bc[2]];
    const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
    if (n[2] > 0.05) continue;
    polys.push({ z: c[2], pts: f.v.map(P), fill: shade(f.col, n, false) });
  }
  polys.sort((a, b) => b.z - a.z);
  g.lineJoin = 'round';
  g.lineWidth = 0.5;
  for (const p of polys) {
    g.beginPath();
    p.pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
    g.closePath(); g.fillStyle = p.fill; g.strokeStyle = p.fill; g.fill(); g.stroke();
  }

  // antenna tip
  const tip = P(ANT_TIP);
  const pulse = 0.6 + 0.4 * Math.sin(t * (v.state === 'talk' ? 9 : 3));
  g.fillStyle = `rgba(255,178,36,${0.25 * pulse})`;
  g.beginPath(); g.arc(tip[0], tip[1], R * 0.18, 0, 7); g.fill();
  g.fillStyle = '#FFB224'; g.beginPath(); g.arc(tip[0], tip[1], R * 0.08, 0, 7); g.fill();

  // face (only when it faces us)
  const faceZ = rot([0, 0, -1], yaw, pitch, roll)[2];
  if (faceZ < -0.2) {
    const blinkCycle = (t + v.seed * 3) % 4.2;
    const blink = blinkCycle < 0.12 ? 0.12 : 1;
    const listen = v.state === 'listen' ? 1.15 : 1;
    g.save();
    g.shadowColor = 'rgba(255,178,36,.9)';
    g.shadowBlur = R * 0.25;
    g.fillStyle = '#FFC24D';
    for (const e of EYES) {
      const q = P(e);
      const w = R * 0.17, h = R * 0.27 * blink * listen;
      g.beginPath(); g.roundRect(q[0] - w / 2, q[1] - h / 2, w, h, Math.min(w, h) / 2); g.fill();
    }
    g.strokeStyle = '#FFC24D'; g.lineCap = 'round';
    if (v.state === 'talk' && v.level > 0) {
      const m = P(MOUTH);
      const bw = R * 0.055, gap = R * 0.035;
      for (let i = -2; i <= 2; i++) {
        const h = R * (0.05 + 0.16 * v.level * Math.abs(Math.sin(t * 13 + i * 1.7)) * (1 - Math.abs(i) * 0.15));
        g.beginPath(); g.roundRect(m[0] + i * (bw + gap) - bw / 2, m[1] - h / 2, bw, h, bw / 2); g.fill();
      }
    } else {
      const s = SMILE.map(P);
      g.lineWidth = R * 0.055;
      g.beginPath(); g.moveTo(s[0][0], s[0][1]); g.quadraticCurveTo(s[1][0] * 2 - (s[0][0] + s[2][0]) / 2, s[1][1] * 2 - (s[0][1] + s[2][1]) / 2, s[2][0], s[2][1]); g.stroke();
    }
    g.restore();
  }
}

function loop(now: number) {
  let anyVisible = false;
  if (now - lastDraw > 32) {
    lastDraw = now;
    for (const v of views) {
      if (!v.cv.isConnected || v.cv.offsetParent === null) continue;
      anyVisible = true;
      draw(v, now);
    }
  } else anyVisible = true;
  if (anyVisible && !document.hidden && views.size) requestAnimationFrame(loop);
  else running = false;
}
function kick() {
  if (running) return;
  running = true;
  requestAnimationFrame(loop);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });

export function mountBot(cv: HTMLCanvasElement) {
  const v: View = { cv, g: cv.getContext('2d')!, size: 0, state: 'idle', level: 0, seed: Math.random() * 10 };
  views.add(v);
  kick();
  return {
    setState(s: BotState, level = 1) { v.state = s; v.level = level; kick(); },
    wake: kick,
    destroy() { views.delete(v); },
  };
}
