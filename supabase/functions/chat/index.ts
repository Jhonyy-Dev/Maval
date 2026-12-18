// Website assistant for maval.tech, answered by an open model on Groq. Deploy: supabase functions deploy chat
// Secret: GROQ_API_KEY (Supabase dashboard > Edge Functions > Secrets). Optional GROQ_CHAT_MODEL to change the model.
const KEY = Deno.env.get("GROQ_API_KEY");
const MODELS = [Deno.env.get("GROQ_CHAT_MODEL"), "openai/gpt-oss-120b", "openai/gpt-oss-20b"].filter(Boolean) as string[];
const ORIGINS = ["https://maval.tech", "https://www.maval.tech", "http://localhost:5173"];
const SYSTEM = `You are "Maval Assistant", the website assistant of Maval Tech (maval.tech), a software studio based in Manhattan, New York that works with clients worldwide.
Services: web system development (management systems, cloud platforms), website creation (corporate sites, landing pages, online stores; responsive and SEO-optimized), AI chatbot development, custom software development, e-commerce development. Also UI/UX design, mobile apps, digital marketing, data analysis and SEO.
Phone: +1 (929) 549-3683. Visitors can request a free 30-minute consultation call in this chat.
Reply in the visitor's language (often English or Spanish). Keep replies under 70 words, warm and specific, plain text with no markdown. Never invent prices, timelines, client names, guarantees or past results: say a quote depends on scope and offer the free consultation. Ask one question at a time. When the visitor wants to book, schedule, meet, get a quote or talk to a person, call the open_booking tool and tell them to pick a slot in the card that appears.
Some visitor messages are transcribed from voice notes or a voice call and may contain small transcription mistakes: understand what they mean and answer that, without commenting on the transcription.`;

const TOOLS = [{
  type: "function",
  function: {
    name: "open_booking",
    description: "Show the booking card so the visitor can pick a day and time for a free 30-minute consultation call.",
    parameters: { type: "object", properties: { service: { type: "string", description: "Service the visitor is interested in, if known" } }, additionalProperties: false },
  },
}];

const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now(), list = (hits.get(ip) ?? []).filter((t) => now - t < 600_000);
  list.push(now); hits.set(ip, list);
  return list.length > 30;
}

type Msg = { role: "system" | "user" | "assistant"; content: string };
type Choice = { message?: { content?: string | null; tool_calls?: { function?: { name?: string; arguments?: string } }[] } };

async function complete(messages: Msg[]) {
  let last = "";
  for (const model of MODELS) {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages, tools: TOOLS, tool_choice: "auto", temperature: 0.5, max_completion_tokens: 1200, reasoning_effort: "low" }),
    });
    if (r.ok) return (await r.json() as { choices?: Choice[] }).choices?.[0]?.message;
    last = `${model} ${r.status} ${(await r.text()).slice(0, 300)}`;
    if (r.status !== 404 && r.status !== 400) break; // only move on when the model is unavailable
  }
  throw new Error(last);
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
  if (!KEY) return json({ error: "not_configured" }, 503);
  if (limited(req.headers.get("x-forwarded-for") ?? "unknown")) return json({ error: "rate_limited" }, 429);

  let body: { messages?: { role: string; content: string }[]; voice?: boolean };
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const msgs: Msg[] = [];
  for (const m of (body.messages ?? []).slice(-14)) {
    if ((m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string" || !m.content.trim()) continue;
    const content = m.content.slice(0, 1500), prev = msgs[msgs.length - 1];
    if (prev && prev.role === m.role) prev.content += "\n" + content;
    else msgs.push({ role: m.role, content });
  }
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length) return json({ error: "no_messages" }, 400);

  const system = SYSTEM + (body.voice ? "\nThis is a live voice call: answer in at most two short spoken sentences, with no lists or symbols." : "");
  try {
    const m = await complete([{ role: "system", content: system }, ...msgs]);
    let booking: { service?: string } | null = null;
    for (const c of m?.tool_calls ?? []) {
      if (c.function?.name !== "open_booking") continue;
      try {
        const s = (JSON.parse(c.function.arguments || "{}") as { service?: unknown }).service;
        booking = typeof s === "string" ? { service: s.slice(0, 60) } : {};
      } catch { booking = {}; }
    }
    const text = (m?.content ?? "").replace(/\*\*|__|^#+\s/gm, "").trim();
    return json({ text, booking });
  } catch (err) {
    console.error("groq", String(err));
    return json({ error: "upstream" }, 502);
  }
});
