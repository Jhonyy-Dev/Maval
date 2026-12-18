// Website assistant for maval.tech. Deploy: supabase functions deploy chat
// Secret: supabase secrets set ANTHROPIC_API_KEY=...
import Anthropic from "npm:@anthropic-ai/sdk@1.22.0";

const client = new Anthropic(); // reads ANTHROPIC_API_KEY
const ORIGINS = ["https://maval.tech", "https://www.maval.tech", "http://localhost:5173"];
const SYSTEM = `You are "Maval Assistant", the website assistant of Maval Tech (maval.tech), a software studio based in Manhattan, New York that works with clients worldwide.
Services: web system development (management systems, cloud platforms), website creation (corporate sites, landing pages, online stores; responsive and SEO-optimized), AI chatbot development, custom software development, e-commerce development. Also UI/UX design, mobile apps, digital marketing, data analysis and SEO.
Phone: +1 (929) 549-3683. Visitors can request a free 30-minute consultation call in this chat.
Reply in the visitor's language (often English or Spanish). Keep replies under 70 words, warm and specific, plain text with no markdown. Never invent prices, timelines, client names, guarantees or past results: say a quote depends on scope and offer the free consultation. Ask one question at a time. When the visitor wants to book, schedule, meet, get a quote or talk to a person, call the open_booking tool and tell them to pick a slot in the card that appears.
Some visitor messages are transcribed from voice notes or a voice call and may contain small transcription mistakes: understand what they mean and answer that, without commenting on the transcription.`;

const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now(), list = (hits.get(ip) ?? []).filter((t) => now - t < 600_000);
  list.push(now); hits.set(ip, list);
  return list.length > 30;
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
  if (limited(req.headers.get("x-forwarded-for") ?? "unknown")) return json({ error: "rate_limited" }, 429);

  let body: { messages?: { role: string; content: string }[]; voice?: boolean };
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const msgs: Anthropic.MessageParam[] = [];
  for (const m of (body.messages ?? []).slice(-14)) {
    if ((m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string" || !m.content.trim()) continue;
    const content = m.content.slice(0, 1500), prev = msgs[msgs.length - 1];
    if (prev && prev.role === m.role) prev.content += "\n" + content;
    else msgs.push({ role: m.role, content });
  }
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length) return json({ error: "no_messages" }, 400);

  try {
    const res = await client.messages.create({
      model: "claude-haiku-5-5",
      max_tokens: 2048,
      output_config: { effort: "low" },
      system: SYSTEM + (body.voice ? "\nThis is a live voice call: answer in at most two short spoken sentences." : ""),
      tools: [{
        name: "open_booking",
        description: "Show the booking card so the visitor can pick a day and time for a free 30-minute consultation call.",
        input_schema: { type: "object", properties: { service: { type: "string", description: "Service the visitor is interested in, if known" } }, additionalProperties: false },
      }],
      messages: msgs,
    });
    if (res.stop_reason === "refusal") return json({ text: "I can't help with that one, but I'm happy to answer questions about your project or book you a free call.", booking: null });
    let text = "", booking: { service?: string } | null = null;
    for (const b of res.content) {
      if (b.type === "text") text += b.text;
      else if (b.type === "tool_use" && b.name === "open_booking") {
        const s = (b.input as { service?: unknown }).service;
        booking = typeof s === "string" ? { service: s.slice(0, 60) } : {};
      }
    }
    return json({ text: text.trim(), booking });
  } catch (err) {
    if (err instanceof Anthropic.APIError) console.error("anthropic", err.status, err.message);
    else console.error(err);
    return json({ error: "upstream" }, 502);
  }
});
