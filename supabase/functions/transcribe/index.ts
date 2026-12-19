// Turns a visitor's voice note into text with Groq (Whisper). Deploy: supabase functions deploy transcribe
import { cors, groqReady, limited, listen } from "../_shared/assistant.ts";
import { allow, clientIp } from "../_shared/security.ts";
const MAX_BYTES = 4 * 1024 * 1024;

Deno.serve(async (req) => {
  const h = cors(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...h, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!groqReady) return json({ error: "not_configured" }, 503);
  if (limited(req, 20)) return json({ error: "rate_limited" }, 429);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 64_000) return json({ error: "too_long" }, 413);
  if (!(await allow(clientIp(req), "stt", 20, 120))) return json({ error: "rate_limited" }, 429);
  let audio: File | null = null;
  try { const f = (await req.formData()).get("audio"); audio = f instanceof File ? f : null; } catch { /* below */ }
  if (!audio || audio.size < 800) return json({ error: "no_audio" }, 400);
  if (audio.size > MAX_BYTES) return json({ error: "too_long" }, 413);
  try { return json({ text: await listen(audio) }); }
  catch (err) { console.error(String(err)); return json({ error: "upstream" }, 502); }
});
