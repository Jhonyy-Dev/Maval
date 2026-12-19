// Shared protections for the Edge Functions (2026-12-18).
//  - clientIp: the visitor's real IP. Cloudflare sets CF-Connecting-IP and refuses requests that try to send
//    their own; X-Forwarded-For can carry values the sender made up, so it is only a fallback.
//  - allow: rate limit kept in Postgres (survives restarts and scaling), on top of the in-memory one.
//  - sign / verify: the assistant's replies are signed, so a visitor cannot invent "earlier replies"
//    in the history the browser sends back.
//  - clean / waSafe: strip invisible and control characters; waSafe also neutralizes links and
//    WhatsApp formatting so visitor text cannot fake lines or plant clickable links in the owner's notices.
const URL_ = Deno.env.get("SUPABASE_URL") ?? "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const HDR = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

export function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf && /^[0-9a-f.:]{3,45}$/i.test(cf)) return cf;
  const xff = (req.headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const ip = xff[0] ?? "";
  return /^[0-9a-f.:]{3,45}$/i.test(ip) ? ip : "unknown";
}

/** Same result for equal strings, in time that does not depend on where they differ. */
export function safeEqual(a: string, b: string) {
  if (!a || !b) return false;
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB]/g;

/** Text without invisible or control characters, whitespace collapsed, at most `max` characters. */
export function clean(s: unknown, max = 500): string {
  if (typeof s !== "string") return "";
  return s.normalize("NFKC").replace(INVISIBLE, "").replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, max);
}

/** Visitor text that is safe to put in a WhatsApp message: one line, no formatting, links that do not open. */
export function waSafe(s: unknown, max = 200): string {
  return clean(s, max * 2)
    .replace(/[*_~`>|]/g, "")
    .replace(/\b(https?|ftp|wss?):\/\//gi, (m) => m.replace(/:\/\//, "[:]//").replace(/^h/i, "hx"))
    .replace(/\b((?:[a-z0-9-]+\.)+)(com|net|org|io|xyz|ru|top|click|link|info|biz|site|online|live|me|app|co|tk|ml|ga|cf|gq|pe|es|mx|ar|cl|us|uk|de|fr|br|tv|ly|gl|gg|to|cc|sh|ai|dev)\b/gi, (_m, host: string, tld: string) => `${host.replace(/\./g, "[.]")}${tld}`)
    .slice(0, max);
}

/** True if this IP may make one more `kind` request (at most `max10` per 10 minutes and `maxDay` per day). */
export async function allow(ip: string, kind: string, max10: number, maxDay: number): Promise<boolean> {
  if (!KEY || !URL_) return true;
  try {
    const r = await fetch(`${URL_}/rest/v1/rpc/api_hit`, { method: "POST", headers: HDR, body: JSON.stringify({ p_ip: ip, p_kind: kind, p_max10: max10, p_maxday: maxDay }), signal: AbortSignal.timeout(2500) });
    if (!r.ok) return true; // the limiter being down must not take the chat down
    return (await r.json()) !== false;
  } catch {
    return true;
  }
}

/** Records something suspicious; the visits feed reports it to the owner's WhatsApp. */
export async function securityEvent(ip: string, kind: string, detail: string, visit?: string | null) {
  if (!KEY || !URL_) return;
  const visit_id = visit && /^[0-9a-f-]{36}$/i.test(visit) ? visit : null;
  await fetch(`${URL_}/rest/v1/security_events`, { method: "POST", headers: { ...HDR, Prefer: "return=minimal" }, body: JSON.stringify({ ip, kind, detail: clean(detail, 400), visit_id }) }).catch(() => {});
}

let keyP: Promise<CryptoKey> | null = null;
function hmacKey() {
  // Derived from the service role key, which only the server has.
  keyP ??= crypto.subtle.importKey("raw", new TextEncoder().encode(`maval-chat-v1:${KEY}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return keyP;
}
/** Signature of a reply the assistant really gave. */
export async function sign(text: string): Promise<string> {
  const mac = await crypto.subtle.sign("HMAC", await hmacKey(), new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(mac).slice(0, 18))).replace(/[+/=]/g, (c) => (c === "+" ? "-" : c === "/" ? "_" : ""));
}
export async function verify(text: string, sig: unknown): Promise<boolean> {
  return typeof sig === "string" && sig.length > 10 && safeEqual(await sign(text), sig);
}
