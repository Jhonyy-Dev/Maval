// Visit log for the owner's WhatsApp notices.
//  POST  (from the site, text/plain JSON)   {id, t: "start"|"beat"|"end", active, actions, tz, local, lang, ...}
//  GET   ?feed   header x-feed-token        -> {messages: [{id, kind: "start"|"end", text}]}  (for the WhatsApp bot)
//  POST  ?ack    header x-feed-token        {start: [ids], end: [ids]}  marks those notices as sent
// The browser cannot send headers with sendBeacon, so deploy with --no-verify-jwt. The table is only reachable
// with the service role key, which Supabase gives this function; the feed needs the VISITS_FEED_TOKEN secret.
import { cors } from "../_shared/assistant.ts";
import { clean, clientIp, safeEqual, waSafe } from "../_shared/security.ts";

const DB = `${Deno.env.get("SUPABASE_URL")}/rest/v1/visits`;
const BOOKINGS = `${Deno.env.get("SUPABASE_URL")}/rest/v1/bookings`;
const EVENTS = `${Deno.env.get("SUPABASE_URL")}/rest/v1/security_events`;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const FEED = Deno.env.get("VISITS_FEED_TOKEN") ?? "";
const HDR = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMA_OFFSET_H = 5; // owner's time zone, America/Lima (UTC-5, no daylight saving)
const STALE_MIN = 3; // no sign of life for this long = the visitor left
const CLOSE_GRACE_S = 20; // a page close followed by a reload within this time is the same visit

type Action = { s: number; k: string; d?: string };
type Visit = {
  id: string; started_at: string; last_seen: string; ended_at: string | null;
  country: string | null; region: string | null; city: string | null; tz: string | null; local_time: string | null;
  lang: string | null; site_lang: string | null; device: string | null; referrer: string | null; utm: string | null;
  actions: Action[]; active_s: number; start_sent: boolean; end_sent: boolean; ip: string | null;
};

const str = (v: unknown, max: number) => (typeof v === "string" ? clean(v, max) || null : null);
/** Accepts the value only if it looks like what the site sends (anything else is dropped). */
const only = (v: unknown, re: RegExp, max: number) => { const x = str(v, max); return x && re.test(x) ? x : null; };

function cleanActions(raw: unknown): Action[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 80).flatMap((a) => {
    if (!a || typeof a !== "object") return [];
    const { s, k, d } = a as Record<string, unknown>;
    if (typeof k !== "string") return [];
    if (!/^[a-z]{2,12}$/.test(k)) return [];
    return [{ s: Math.max(0, Math.min(86400, Math.round(Number(s) || 0))), k, d: typeof d === "string" ? clean(d, 160) : undefined }];
  });
}

async function geo(ip: string) {
  if (!ip || ip === "unknown") return {};
  try {
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country,country_code,region,city`, { signal: AbortSignal.timeout(2500) });
    const j = await r.json() as { success?: boolean; country?: string; country_code?: string; region?: string; city?: string };
    if (!j.success) return {};
    let country = j.country ?? null;
    try { if (j.country_code) country = `${flag(j.country_code)} ${new Intl.DisplayNames(["es"], { type: "region" }).of(j.country_code) ?? country}`; } catch { /* keep English name */ }
    return { country, region: j.region ?? null, city: j.city ?? null };
  } catch {
    return {};
  }
}
const flag = (cc: string) => cc.toUpperCase().replace(/./g, (c) => String.fromCodePoint(0x1f1a5 + c.charCodeAt(0)));

async function track(req: Request) {
  const raw = await req.text();
  if (raw.length > 24_000) return 413;
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw); } catch { return 400; }
  const id = String(b.id ?? "");
  if (!UUID.test(id)) return 400;
  const t = b.t === "start" ? "start" : b.t === "end" ? "end" : "beat";
  const now = new Date().toISOString();
  const common = { last_seen: now, active_s: Math.max(0, Math.min(86400, Number(b.active) || 0)), actions: cleanActions(b.actions) };
  if (t === "start") {
    // Only the visit's description: if an update or the close arrived first (the geo lookup takes a moment),
    // the row already exists and keeps its actions, time and end.
    const ip = clientIp(req);
    const row = {
      id, ip, ...(await geo(ip)),
      tz: only(b.tz, /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/, 60),
      local_time: only(b.local, /^[\p{L}\p{N} ,.:]+$/u, 80),
      lang: only(b.lang, /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/, 20),
      site_lang: b.siteLang === "es" ? "es" : "en",
      device: only(b.device, /^[\p{L} ·]+$/u, 80),
      screen: only(b.screen, /^\d{2,5}x\d{2,5}$/, 20),
      referrer: only(b.ref, /^[a-z0-9.-]+\.[a-z]{2,}$/i, 120),
      utm: only(b.utm, /^[\w.-]{1,60}$/, 60),
    };
    const r = await fetch(DB, { method: "POST", headers: { ...HDR, Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(row) });
    return r.ok ? 204 : 500;
  }
  // beat / end: update the visit; a reload after a close reopens it.
  const patch = { ...common, ended_at: t === "end" ? now : null };
  const r = await fetch(`${DB}?id=eq.${id}&end_sent=eq.false`, { method: "PATCH", headers: { ...HDR, Prefer: "return=representation" }, body: JSON.stringify(patch) });
  if (!r.ok) return 500;
  if (((await r.json()) as unknown[]).length === 0) {
    // Unknown visit (its start never arrived) or already reported: record it only if it is new.
    await fetch(DB, { method: "POST", headers: { ...HDR, Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ id, ...patch }) });
  }
  return 204;
}

/* ---------------------------------------------------------------- messages for WhatsApp */
const dur = (s: number) => {
  s = Math.max(0, Math.round(s));
  if (s < 60) return `${s} s`;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h} h ${m} min` : `${m} min${r ? ` ${r} s` : ""}`;
};
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const place = (v: Visit) => [v.city, v.region && v.region !== v.city ? v.region : null].filter(Boolean).join(", ");
const countryOf = (v: Visit) => v.country ?? (v.tz ? `zona horaria ${v.tz}` : "país desconocido");

function startText(v: Visit, n: number) {
  const lines = [
    `🟢 *Nuevo visitante en maval.tech*${n ? ` (#${n} de hoy)` : ""}`,
    `🌎 País: ${countryOf(v)}${place(v) ? ` · ${place(v)}` : ""}`,
    `🔢 IP: ${v.ip ?? "desconocida"}`,
    `🕐 Hora del visitante: ${v.local_time ?? "desconocida"}${v.tz ? ` (${v.tz})` : ""}`,
    `💻 Dispositivo: ${v.device ?? "desconocido"}`,
    `🗣️ Idioma del navegador: ${v.lang ?? "?"} · web en ${v.site_lang === "es" ? "español" : "inglés"}`,
    `↪️ Llegó desde: ${v.utm ? `${waSafe(v.utm, 60)} (campaña)` : v.referrer ? waSafe(v.referrer, 120) : "entró directo (escribió la dirección o un enlace guardado)"}`,
  ];
  return lines.join("\n");
}

function endText(v: Visit) {
  const end = Date.parse(v.ended_at ?? v.last_seen);
  const total = (end - Date.parse(v.started_at)) / 1000;
  const acts = v.actions ?? [];
  const views = acts.filter((a) => a.k === "view").map((a) => a.d);
  const rest = acts.filter((a) => a.k !== "view");
  const lines = [
    `🔴 *Se fue el visitante de ${countryOf(v)}*${v.ip ? ` (IP ${v.ip})` : ""}`,
    `⏱️ Tiempo en la web: ${dur(total)}${v.active_s && Math.abs(v.active_s - total) > 5 ? ` (${dur(v.active_s)} con la página a la vista)` : ""}`,
  ];
  if (!views.length && !rest.length) lines.push("📋 Solo vio el inicio y se fue, sin interactuar.");
  else {
    lines.push("📋 *Lo que hizo:*");
    if (views.length) lines.push(`👀 Secciones que vio: ${views.map((x) => waSafe(x, 40)).join(", ")}`);
    for (const a of rest.slice(0, 40)) lines.push(`• ${clock(a.s)} ${waSafe(a.d ?? a.k, 170)}`);
    if (rest.length > 40) lines.push(`• …y ${rest.length - 40} acciones más`);
  }
  return lines.join("\n");
}

type Booking = { id: number; created_at: string; service: string; day: string; time: string; timezone: string | null; name: string; email: string; visit_id: string | null; lang: string | null; ip: string | null };

async function bookingTexts() {
  const since = new Date(Date.now() - 48 * 3600_000).toISOString();
  const r = await fetch(`${BOOKINGS}?select=*&notified=eq.false&created_at=gte.${since}&order=created_at.asc&limit=20`, { headers: HDR });
  if (!r.ok) return [];
  const list = await r.json() as Booking[];
  const ids = list.map((b) => b.visit_id).filter((x): x is string => !!x && UUID.test(x));
  const visits = new Map<string, Visit>();
  if (ids.length) {
    const v = await fetch(`${DB}?select=*&id=in.(${ids.join(",")})`, { headers: HDR });
    if (v.ok) for (const x of await v.json() as Visit[]) visits.set(x.id, x);
  }
  return list.map((b) => {
    const v = b.visit_id ? visits.get(b.visit_id) : undefined;
    const lines = [
      "📅 *¡Nueva cita solicitada en maval.tech!*",
      `👤 Nombre: ${waSafe(b.name, 80)}`,
      `✉️ Correo: ${clean(b.email, 120).replace(/[*_~`\s]/g, "")}`,
      `🛠️ Servicio: ${waSafe(b.service, 60)}`,
      `🗓️ Fecha: ${waSafe(b.day, 40)} a las ${waSafe(b.time, 20)} (hora de Nueva York)`,
      `🔢 IP: ${b.ip ?? "desconocida"}`,
    ];
    if (v) {
      lines.push(`🌎 Desde: ${countryOf(v)}${place(v) ? ` · ${place(v)}` : ""}`);
      if (v.local_time) lines.push(`🕐 Hora del cliente al pedirla: ${new Date(b.created_at).toLocaleString("es-ES", { timeZone: v.tz ?? "America/New_York", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}${v.tz ? ` (${v.tz})` : ""}`);
      if (v.device) lines.push(`💻 ${waSafe(v.device, 80)}`);
    }
    lines.push(`🗣️ Habla: ${b.lang === "es" ? "español" : b.lang === "en" ? "inglés" : "?"}`);
    lines.push("👉 Escríbele para confirmar la cita y enviarle el enlace de la reunión.");
    return { id: String(b.id), kind: "booking" as const, text: lines.join("\n") };
  });
}

type SecEvent = { id: number; at: string; ip: string | null; kind: string; detail: string | null; visit_id: string | null };
const KIND: Record<string, string> = {
  ai_attack: "Intentó manipular a la IA del chat (hackeo / inyección de instrucciones)",
  ai_attack_voice: "Intentó manipular a la IA por voz (hackeo / inyección de instrucciones)",
  comment_blocked: "Intentó publicar un comentario con enlaces o código (bloqueado)",
  rate_comments: "Mandó demasiados comentarios seguidos (bloqueado)",
  rate_bookings: "Mandó demasiadas citas seguidas (bloqueado)",
};

/** One alert per IP with everything it tried since the last alert. */
async function alertTexts() {
  const since = new Date(Date.now() - 48 * 3600_000).toISOString();
  const r = await fetch(`${EVENTS}?select=*&notified=eq.false&at=gte.${since}&order=at.asc&limit=100`, { headers: HDR });
  if (!r.ok) return [];
  const byIp = new Map<string, SecEvent[]>();
  for (const e of await r.json() as SecEvent[]) byIp.set(e.ip ?? "?", [...(byIp.get(e.ip ?? "?") ?? []), e]);
  const out: { id: string; kind: "alert"; text: string }[] = [];
  for (const [ip, list] of byIp) {
    const g = await geo(ip);
    const lines = [
      "🚨 *Alerta de seguridad en maval.tech*",
      `🔢 IP: ${ip}`,
      `🌎 Desde: ${g.country ?? "desconocido"}${g.city ? ` · ${g.city}` : ""}`,
      `⚠️ ${[...new Set(list.map((e) => KIND[e.kind] ?? e.kind))].join(" · ")}`,
      ...list.slice(-4).filter((e) => e.detail).map((e) => `💬 "${waSafe(e.detail, 160)}"`),
      `🛡️ Todo bloqueado, la web sigue segura.${list.length > 1 ? ` (${list.length} intentos)` : ""}`,
    ];
    out.push({ id: list.map((e) => e.id).join(","), kind: "alert", text: lines.join("\n") });
  }
  return out;
}

async function feed() {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const r = await fetch(`${DB}?select=*&started_at=gte.${since}&or=(start_sent.eq.false,end_sent.eq.false)&order=started_at.asc&limit=50`, { headers: HDR });
  if (!r.ok) throw new Error(`db ${r.status}`);
  const rows = await r.json() as Visit[];
  // Number of each visit within the owner's day (Lima).
  const dayMs = 86400_000, off = LIMA_OFFSET_H * 3600_000;
  const midnight = new Date(Math.floor((Date.now() - off) / dayMs) * dayMs + off).toISOString();
  const today = await fetch(`${DB}?select=id,started_at&started_at=gte.${midnight}&order=started_at.asc&limit=2000`, { headers: HDR });
  const order = new Map(((await today.json()) as { id: string }[]).map((x, i) => [x.id, i + 1]));
  const now = Date.now();
  const messages: { id: string; kind: "start" | "end" | "booking" | "alert"; text: string }[] = [];
  messages.push(...await alertTexts());
  messages.push(...await bookingTexts());
  for (const v of rows) {
    // A visit whose description has not arrived yet waits a minute for it.
    if (!v.start_sent && (v.device || now - Date.parse(v.started_at) > 60_000)) messages.push({ id: v.id, kind: "start", text: startText(v, order.get(v.id) ?? 0) });
    const seen = now - Date.parse(v.last_seen);
    const gone = (v.ended_at && seen > CLOSE_GRACE_S * 1000) || seen > STALE_MIN * 60_000;
    if (!v.end_sent && gone) messages.push({ id: v.id, kind: "end", text: endText(v) });
  }
  return messages;
}

async function ack(body: { start?: unknown; end?: unknown; booking?: unknown; alert?: unknown }) {
  const evs = (Array.isArray(body.alert) ? body.alert : []).flatMap((x) => (typeof x === "string" ? x.split(",") : [])).filter((i) => /^\d{1,18}$/.test(i)).slice(0, 200);
  if (evs.length) await fetch(`${EVENTS}?id=in.(${evs.join(",")})`, { method: "PATCH", headers: { ...HDR, Prefer: "return=minimal" }, body: JSON.stringify({ notified: true }) });
  const nums = Array.isArray(body.booking) ? body.booking.filter((i) => typeof i === "string" && /^\d{1,18}$/.test(i)).slice(0, 100) : [];
  if (nums.length) await fetch(`${BOOKINGS}?id=in.(${nums.join(",")})`, { method: "PATCH", headers: { ...HDR, Prefer: "return=minimal" }, body: JSON.stringify({ notified: true }) });
  const ids = (x: unknown) => (Array.isArray(x) ? x.filter((i) => typeof i === "string" && UUID.test(i)).slice(0, 100) : []);
  for (const [col, list] of [["start_sent", ids(body.start)], ["end_sent", ids(body.end)]] as const) {
    if (!list.length) continue;
    await fetch(`${DB}?id=in.(${list.join(",")})`, { method: "PATCH", headers: { ...HDR, Prefer: "return=minimal" }, body: JSON.stringify({ [col]: true }) });
  }
}

const hits = new Map<string, number[]>();
function limited(req: Request, max: number) {
  const ip = clientIp(req);
  const now = Date.now(), list = (hits.get(ip) ?? []).filter((t) => now - t < 600_000);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > max;
}

Deno.serve(async (req) => {
  const h = { ...cors(req), "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  const url = new URL(req.url);
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...h, "Content-Type": "application/json" } });
  if (!KEY) return json({ error: "not_configured" }, 503);

  if (url.searchParams.has("feed") || url.searchParams.has("ack")) {
    if (!FEED || !safeEqual(req.headers.get("x-feed-token") ?? "", FEED)) return json({ error: "forbidden" }, 403);
    try {
      if (url.searchParams.has("ack")) { await ack(await req.json()); return json({ ok: true }); }
      return json({ messages: await feed() });
    } catch (e) {
      console.error("feed", String(e));
      return json({ error: "feed_failed" }, 500);
    }
  }

  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (limited(req, 120)) return new Response(null, { status: 429, headers: h });
  try {
    return new Response(null, { status: await track(req), headers: h });
  } catch (e) {
    console.error("track", String(e));
    return new Response(null, { status: 500, headers: h });
  }
});
