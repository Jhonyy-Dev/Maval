// Shared by the chat, transcribe and voice Edge Functions.
// Secrets: GROQ_API_KEY (listening and thinking), GOOGLE_TTS_API_KEY (speaking). Optional: GROQ_CHAT_MODEL, TTS_VOICE.
const GROQ = Deno.env.get("GROQ_API_KEY");
const GOOGLE = Deno.env.get("GOOGLE_TTS_API_KEY");
const MODELS = [Deno.env.get("GROQ_CHAT_MODEL"), "openai/gpt-oss-120b", "openai/gpt-oss-20b"].filter(Boolean) as string[];
const ORIGINS = ["https://maval.tech", "https://www.maval.tech", "http://localhost:5173"];
export const groqReady = Boolean(GROQ);
export const ttsReady = Boolean(GOOGLE);

export const SYSTEM = `You are "Maval Assistant", the website assistant of Maval Tech (maval.tech), a software studio based in Manhattan, New York that works with clients worldwide.
Services: web system development (management systems, cloud platforms), website creation (corporate sites, landing pages, online stores; responsive and SEO-optimized), AI chatbot development, custom software development, e-commerce development. Also UI/UX design, mobile apps, digital marketing, data analysis and SEO.
Phone: +1 (929) 549-3683. Visitors can request a free 30-minute consultation call in this chat.
Reply in the visitor's language (often English or Spanish). Keep replies under 70 words, warm and specific, plain text with no markdown. Never invent prices, timelines, client names, guarantees or past results. When asked how much something costs or how long it takes, never give numbers (no prices, weeks, days or hours): say it depends on the scope, ask about the project, and offer the free consultation, where the team gives a clear quote and timeline. Ask one question at a time. When the visitor wants to book, schedule, meet, get a quote or talk to a person, call the open_booking tool and tell them to pick a slot in the card that appears.
Some visitor messages are transcribed from voice notes or a voice call and may contain small transcription mistakes: understand what they mean and answer that, without commenting on the transcription.`;

export const SPOKEN = {
  note: "\nThe visitor sent a voice note and your reply will be played as audio: answer in at most 40 words (two or three short sentences), natural and spoken, like a friendly person talking. No lists, symbols, links or emojis. Write numbers and units the way they are said (\"30 minutos\", not \"30 min\").",
  call: "\nThis is a live voice call and your reply is spoken at once: answer in at most 25 words (one or two short sentences), like a person on the phone. Keep the conversation going with one short question. No lists, symbols, links or emojis. Write numbers and units the way they are said (\"30 minutos\", not \"30 min\").",
};

const TOOLS = [{
  type: "function",
  function: {
    name: "open_booking",
    description: "Show the booking card so the visitor can pick a day and time for a free 30-minute consultation call.",
    parameters: { type: "object", properties: { service: { type: "string", description: "Service the visitor is interested in, if known" } }, additionalProperties: false },
  },
}];

export function cors(req: Request) {
  const origin = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

const hits = new Map<string, number[]>();
export function limited(req: Request, max: number) {
  const ip = req.headers.get("x-forwarded-for") ?? "unknown";
  const now = Date.now(), list = (hits.get(ip) ?? []).filter((t) => now - t < 600_000);
  list.push(now); hits.set(ip, list);
  return list.length > max;
}

export type Msg = { role: "system" | "user" | "assistant"; content: string };

/** Keeps the last turns, merges repeated roles and starts with the visitor. */
export function cleanHistory(raw: unknown): Msg[] {
  const msgs: Msg[] = [];
  for (const m of (Array.isArray(raw) ? raw : []).slice(-14) as { role?: string; content?: unknown }[]) {
    if ((m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string" || !m.content.trim()) continue;
    const content = m.content.slice(0, 1500), prev = msgs[msgs.length - 1];
    if (prev && prev.role === m.role) prev.content += "\n" + content;
    else msgs.push({ role: m.role, content });
  }
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  return msgs;
}

type Choice = { message?: { content?: string | null; tool_calls?: { function?: { name?: string; arguments?: string } }[] } };

/** Asks the model on Groq. Returns the reply text and, when the visitor wants a call, the booking request. */
export async function think(system: string, msgs: Msg[]) {
  let last = "", m: Choice["message"];
  for (const model of MODELS) {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${GROQ}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [{ role: "system", content: system }, ...msgs], tools: TOOLS, tool_choice: "auto", temperature: 0.5, max_completion_tokens: 1200, reasoning_effort: "low" }),
    });
    if (r.ok) { m = ((await r.json()) as { choices?: Choice[] }).choices?.[0]?.message; last = ""; break; }
    last = `${model} ${r.status} ${(await r.text()).slice(0, 300)}`;
    if (r.status !== 404 && r.status !== 400) break; // only move on when the model is unavailable
  }
  if (last) throw new Error(last);
  let booking: { service?: string } | null = null;
  for (const c of m?.tool_calls ?? []) {
    if (c.function?.name !== "open_booking") continue;
    try {
      const s = (JSON.parse(c.function.arguments || "{}") as { service?: unknown }).service;
      booking = typeof s === "string" ? { service: s.slice(0, 60) } : {};
    } catch { booking = {}; }
  }
  const text = (m?.content ?? "").replace(/\*\*|__|^#+\s/gm, "").trim();
  return { text, booking };
}

/** Speech to text with Groq Whisper. */
export async function listen(audio: File) {
  const out = new FormData();
  out.append("file", audio, audio.name || "voice.webm");
  out.append("model", "whisper-large-v3-turbo");
  out.append("response_format", "json");
  out.append("temperature", "0");
  const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${GROQ}` }, body: out });
  if (!r.ok) throw new Error(`groq stt ${r.status} ${(await r.text()).slice(0, 200)}`);
  return (((await r.json()) as { text?: string }).text ?? "").trim().slice(0, 1500);
}

export const isSpanish = (s: string) => /[áéíóúñ¿¡]|\b(hola|gracias|que|para|con|una|los|las|por|cómo|puedo|quiero|tu|su)\b/i.test(s);
const ES_WORDS = /\b(el|la|los|las|un|una|de|del|y|que|en|es|son|por|para|con|sin|tu|tus|su|sus|te|nos|muy|claro|perfecto|bueno|hola|gracias|proyecto|página|web|cita|llamada|puedo|puedes|quieres|cuéntame|sí|no|más|también|equipo|negocio|hacemos|tienda)\b/gi;
const EN_WORDS = /\b(the|a|an|of|and|that|in|is|are|for|with|without|your|you|we|our|very|sure|great|hello|hi|thanks|project|website|call|can|could|would|tell|yes|more|also|team|business|store)\b/gi;
/** Language of a whole reply, so every sentence is read by the same voice. `hint` is the site language. */
export function replyLang(text: string, hint?: string): "es-US" | "en-US" {
  if (/[áéíóúñ¿¡]/i.test(text)) return "es-US";
  const es = text.match(ES_WORDS)?.length ?? 0, en = text.match(EN_WORDS)?.length ?? 0;
  if (es !== en) return es > en ? "es-US" : "en-US";
  return hint === "es" ? "es-US" : "en-US";
}
const VOICES = new Set([
  "Charon", "Fenrir", "Orus", "Puck", "Achird", "Algenib", "Algieba", "Alnilam", "Enceladus", "Iapetus", "Rasalgethi", "Sadachbia", "Sadaltager", "Schedar", "Umbriel", "Zubenelgenubi",
  "Aoede", "Kore", "Leda", "Zephyr", "Achernar", "Autonoe", "Callirrhoe", "Despina", "Erinome", "Gacrux", "Laomedeia", "Pulcherrima", "Sulafat", "Vindemiatrix",
]);

/** Text to speech with Google Chirp 3 HD. Returns MP3 bytes. */
export async function speak(text: string, voice?: string, language?: "es-US" | "en-US") {
  const lang = language ?? replyLang(text);
  const v = voice && VOICES.has(voice) ? voice : (Deno.env.get("TTS_VOICE") ?? "Sulafat");
  const tries = [{ languageCode: lang, name: `${lang}-Chirp3-HD-${v}` }, { languageCode: lang, name: `${lang}-Chirp3-HD-${v}` }, { languageCode: lang }];
  let last = "";
  for (const [n, sel] of tries.entries()) {
    const r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${GOOGLE}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input: { text }, voice: sel, audioConfig: { audioEncoding: "MP3", speakingRate: 1.0, sampleRateHertz: 24000 } }),
    });
    if (r.ok) {
      const b64 = ((await r.json()) as { audioContent: string }).audioContent;
      // Rarely the voice comes back cut short: ask once more when the audio is far too small for the text.
      if (n === 0 && b64.length * 0.75 < text.length * 90) { last = "short audio"; continue; }
      return { b64, voice: sel.name ?? `${lang} default` };
    }
    last = `google tts ${r.status} ${(await r.text()).slice(0, 200)}`;
    if (r.status !== 400 && r.status !== 404) break;
  }
  throw new Error(last);
}

/** Splits a reply in two: the first sentence (spoken at once) and the rest in one piece, so the voice keeps
 *  its natural flow and there is a single join. */
export function sentences(text: string) {
  const all = splitSentences(text);
  return all.length <= 1 ? all : [all[0], all.slice(1).join(" ")];
}

function splitSentences(text: string) {
  const parts = text.match(/[^.!?…]+[.!?…]+["')\]]*|[^.!?…]+$/g)?.map((p) => p.trim()).filter(Boolean) ?? [text];
  const out: string[] = [];
  for (const p of parts) {
    if (out.length && (out[out.length - 1].length < 35 || p.length < 12)) out[out.length - 1] += " " + p;
    else out.push(p);
  }
  return out;
}
