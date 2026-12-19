// Voice turn in one request: hear (Groq Whisper), think (Groq) and speak (Google Chirp 3 HD).
// Streams NDJSON lines so the browser can start playing the first sentence while the rest is synthesized:
//   {"type":"heard","text"}  {"type":"reply","text","booking"}  {"type":"audio","i","b64"}  {"type":"done"}  {"type":"error","stage"}
// Form fields: audio (file, optional), say (text to speak as is, optional), history (JSON turns), mode ("note" | "call"), voice.
// Deploy: supabase functions deploy voice
import { cleanHistory, cors, groqReady, guard, isSpanish, limited, listen, refusal, replyLang, safeReply, sentences, speak, SPOKEN, SYSTEM, think, trustedHistory, ttsReady } from "../_shared/assistant.ts";
import { allow, clean, clientIp, securityEvent, sign } from "../_shared/security.ts";
// The only texts the browser may ask to have spoken as they are: the call greeting (anything else would turn
// this into a free text-to-speech service for anyone).
const GREETINGS = new Set(["Hola, soy la asistente de Maval. ¿En qué te puedo ayudar con tu proyecto?", "Hi, this is Maval's assistant. How can I help with your project today?"]);
const MAX_BYTES = 4 * 1024 * 1024;

Deno.serve(async (req) => {
  const h = cors(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...h, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!groqReady) return json({ error: "not_configured" }, 503);
  if (limited(req, 40)) return json({ error: "rate_limited" }, 429);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 64_000) return json({ error: "too_long" }, 413);
  const ip = clientIp(req);
  if (!(await allow(ip, "voice", 30, 200))) return json({ error: "rate_limited" }, 429);

  let form: FormData;
  try { form = await req.formData(); } catch { return json({ error: "bad_form" }, 400); }
  const audio = form.get("audio");
  const say = String(form.get("say") ?? "").trim().slice(0, 400);
  if (say && !GREETINGS.has(say)) return json({ error: "bad_say" }, 400);
  const visit = String(form.get("visit") ?? "") || null;
  const mode = form.get("mode") === "call" ? "call" : "note";
  const voice = String(form.get("voice") ?? "");
  const siteLang = form.get("lang") === "es" ? "es" : "en";
  let history: unknown = [];
  try { history = JSON.parse(String(form.get("history") ?? "[]")); } catch { /* empty */ }
  if (audio instanceof File && audio.size > MAX_BYTES) return json({ error: "too_long" }, 413);
  if (!say && !(audio instanceof File && audio.size >= 800)) return json({ error: "no_audio" }, 400);

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      const send = (o: unknown) => ctrl.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      try {
        let text = say;
        if (!say) {
          let heard = "";
          try { heard = await listen(audio as File); } catch (e) { console.error(String(e)); }
          send({ type: "heard", text: heard });
          if (!heard) { send({ type: "error", stage: "listen" }); return; }
          const msgs = await trustedHistory(history);
          msgs.push({ role: "user", content: clean(heard, 1200) });
          const es = isSpanish(heard) || siteLang === "es";
          const prev = [...msgs].reverse().find((m) => m.role === "assistant")?.content ?? "";
          const [g, r] = await Promise.all([guard(heard, prev), think(SYSTEM + SPOKEN[mode], cleanHistory(msgs))]);
          let booking = r.booking;
          if (g.attack || !g.allowed) {
            if (g.attack) await securityEvent(ip, "ai_attack_voice", heard, visit);
            text = refusal(es, true); booking = null;
          } else {
            text = safeReply(r.text, es, true) || (r.booking ? (es ? "Claro, elige un día y una hora en la tarjeta que te acabo de mostrar." : "Sure, pick a day and time in the card I just opened.") : "");
          }
          send({ type: "reply", text, booking, sig: await sign(text) });
        }
        if (!text || !ttsReady) { if (!ttsReady) send({ type: "error", stage: "speak" }); return; }
        // Synthesize every sentence at once, send them in order as soon as each is ready.
        const lang = replyLang(text, siteLang);
        const jobs = sentences(text).map((s) => { const p = speak(s, voice, lang); p.catch(() => {}); return p; });
        for (let i = 0; i < jobs.length; i++) {
          try { const a = await jobs[i]; send({ type: "audio", i, b64: a.b64, voice: a.voice }); }
          catch (e) { console.error(String(e)); send({ type: "error", stage: "speak" }); break; }
        }
      } catch (e) {
        console.error("voice", String(e));
        send({ type: "error", stage: "think" });
      } finally {
        send({ type: "done" });
        ctrl.close();
      }
    },
  });
  return new Response(stream, { headers: { ...h, "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
});
