// Turns a visitor's voice note into text with Groq (Whisper). Deploy: supabase functions deploy transcribe
// Secret: GROQ_API_KEY (Supabase dashboard > Edge Functions > Secrets)
const ORIGINS = ["https://maval.tech", "https://www.maval.tech", "http://localhost:5173"];
const MAX_BYTES = 4 * 1024 * 1024; // about 2-4 minutes of compressed speech
const KEY = Deno.env.get("GROQ_API_KEY");

const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now(), list = (hits.get(ip) ?? []).filter((t) => now - t < 600_000);
  list.push(now); hits.set(ip, list);
  return list.length > 20;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  const cors = {
    "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!KEY) return json({ error: "not_configured" }, 503);
  if (limited(req.headers.get("x-forwarded-for") ?? "unknown")) return json({ error: "rate_limited" }, 429);

  let audio: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get("audio");
    audio = f instanceof File ? f : null;
  } catch { /* fall through */ }
  if (!audio || audio.size < 800) return json({ error: "no_audio" }, 400);
  if (audio.size > MAX_BYTES) return json({ error: "too_long" }, 413);

  const out = new FormData();
  out.append("file", audio, audio.name || "voice.webm");
  out.append("model", "whisper-large-v3-turbo");
  out.append("response_format", "json");
  out.append("temperature", "0");
  try {
    const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${KEY}` },
      body: out,
    });
    if (!r.ok) {
      console.error("groq", r.status, (await r.text()).slice(0, 300));
      return json({ error: r.status === 429 ? "busy" : "upstream" }, r.status === 429 ? 429 : 502);
    }
    const data = await r.json() as { text?: string };
    return json({ text: (data.text ?? "").trim().slice(0, 1500) });
  } catch (err) {
    console.error(err);
    return json({ error: "upstream" }, 502);
  }
});
