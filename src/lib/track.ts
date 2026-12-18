/*
 * Visit log for the owner: when someone opens the site, what they do, and how long they stay.
 * Sends small JSON beacons to the `visits` Edge Function; the owner's WhatsApp bot reads them from there.
 * No cookies and no personal data: a random id per browser tab, the visitor's time zone, language and device type.
 * Opt out on your own devices with ?notrack (remembered) and back in with ?track.
 */
import { getLang } from './i18n';

const URL_ = `${import.meta.env.VITE_SUPABASE_URL ?? ''}/functions/v1/visits`;
const MAX_ACTIONS = 80;

type Action = { s: number; k: string; d?: string };

let id = '';
let startedAt = 0;
let activeMs = 0;
let visibleSince = 0;
let actions: Action[] = [];
let on = false;
const seen = new Set<string>();

function off() {
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('notrack')) localStorage.setItem('maval-notrack', '1');
    if (q.has('track')) localStorage.removeItem('maval-notrack');
    if (localStorage.getItem('maval-notrack')) return true;
  } catch { /* storage blocked */ }
  return /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|whatsapp/i.test(navigator.userAgent) || navigator.webdriver;
}

function device() {
  const ua = navigator.userAgent;
  const kind = /iPad|Tablet/i.test(ua) ? 'Tablet' : /Mobi|Android|iPhone/i.test(ua) ? 'Móvil' : 'Computadora';
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : '';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return [kind, os, br].filter(Boolean).join(' · ');
}

function active() {
  return Math.round((activeMs + (visibleSince ? performance.now() - visibleSince : 0)) / 1000);
}

function payload(t: 'start' | 'beat' | 'end') {
  const base = { id, t, active: active(), actions };
  if (t !== 'start') return base;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return {
    ...base,
    tz,
    local: new Date().toLocaleString('es-ES', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' }),
    lang: navigator.language,
    siteLang: getLang(),
    device: device(),
    screen: `${screen.width}x${screen.height}`,
    ref: document.referrer ? new URL(document.referrer).hostname : '',
    utm: new URLSearchParams(location.search).get('utm_source') ?? '',
  };
}

function send(t: 'start' | 'beat' | 'end') {
  if (!on || !URL_.startsWith('http')) return;
  const body = JSON.stringify(payload(t));
  // text/plain keeps it a "simple" request: no CORS preflight, and sendBeacon works while the page closes.
  if (t !== 'start' && navigator.sendBeacon?.(URL_, new Blob([body], { type: 'text/plain' }))) return;
  fetch(URL_, { method: 'POST', body, headers: { 'Content-Type': 'text/plain' }, keepalive: true }).catch(() => {});
}

/** This visit's id ('' when not tracked), so a booking can be tied to it. */
export const visitId = () => (on ? id : '');

/** Records something the visitor did. `once` keys are recorded only the first time. */
export function act(kind: string, detail?: string, once = false) {
  if (!on) return;
  const key = kind + '|' + (detail ?? '');
  if (once && seen.has(key)) return;
  seen.add(key);
  if (actions.length >= MAX_ACTIONS) return;
  actions.push({ s: Math.round((Date.now() - startedAt) / 1000), k: kind, d: detail?.slice(0, 160) });
}

const SECTIONS: Record<string, string> = {
  projects: 'Proyectos', numbers: 'Números', why: 'Por qué nosotros', services: 'Servicios', clients: 'Testimonios', contact: 'Contacto',
};

export function startTracking() {
  if (on || off()) return;
  on = true;
  try {
    const prev = JSON.parse(sessionStorage.getItem('maval-visit') ?? 'null') as { id: string; at: number; t0: number; a?: Action[]; ms?: number } | null;
    // A reload in the same tab within 30 minutes continues the same visit, with what was done so far.
    if (prev && Date.now() - prev.at < 30 * 60_000) {
      id = prev.id; startedAt = prev.t0; activeMs = prev.ms ?? 0;
      actions = Array.isArray(prev.a) ? prev.a.slice(0, MAX_ACTIONS) : [];
      actions.forEach((x) => { if (x.k === 'view') seen.add('view|' + (x.d ?? '')); });
    }
  } catch { /* ignore */ }
  const fresh = !id;
  if (fresh) { id = uuid(); startedAt = Date.now(); }
  const save = () => { try { sessionStorage.setItem('maval-visit', JSON.stringify({ id, at: Date.now(), t0: startedAt, a: actions, ms: activeMs + (visibleSince ? performance.now() - visibleSince : 0) })); } catch { /* ignore */ } };
  save();
  visibleSince = document.hidden ? 0 : performance.now();
  send(fresh ? 'start' : 'beat');

  // Sections read: counted once each, when a good part of it was on screen.
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { act('view', SECTIONS[e.target.id] ?? e.target.id, true); io.unobserve(e.target); }
  }), { threshold: 0.35 });
  setTimeout(() => Object.keys(SECTIONS).forEach((s) => { const el = document.getElementById(s); if (el) io.observe(el); }), 1500);

  let beat = window.setInterval(() => { if (!document.hidden) { send('beat'); save(); } }, 45_000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (visibleSince) { activeMs += performance.now() - visibleSince; visibleSince = 0; }
      send('beat'); save();
    } else {
      visibleSince = performance.now();
      clearInterval(beat);
      beat = window.setInterval(() => { if (!document.hidden) { send('beat'); save(); } }, 45_000);
    }
  });
  addEventListener('pagehide', () => { if (visibleSince) { activeMs += performance.now() - visibleSince; visibleSince = 0; } send('end'); save(); });
}

function uuid(): string {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
