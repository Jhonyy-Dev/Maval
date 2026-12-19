// Website assistant for maval.tech (text replies). Deploy: supabase functions deploy chat
// Every message goes through: real-IP rate limits (memory + Postgres), signed history, a guard model that
// keeps the chat on Maval's topics and spots attacks (run alongside the answer, so it adds no wait),
// and a last check on the reply. Attacks are reported to the owner's WhatsApp with the sender's IP.
import { cleanHistory, cors, groqReady, guard, isSpanish, limited, refusal, safeReply, SYSTEM, think, trustedHistory } from "../_shared/assistant.ts";
import { allow, clean, clientIp, securityEvent, sign } from "../_shared/security.ts";

Deno.serve(async (req) => {
  const h = cors(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...h, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!groqReady) return json({ error: "not_configured" }, 503);
  const ip = clientIp(req);
  if (limited(req, 30)) return json({ error: "rate_limited" }, 429);
  if (Number(req.headers.get("content-length") ?? 0) > 40_000) return json({ error: "too_large" }, 413);

  let body: { messages?: unknown; voice?: boolean; lang?: unknown; visit?: unknown };
  try { body = JSON.parse((await req.text()).slice(0, 40_000)); } catch { return json({ error: "bad_json" }, 400); }
  if (!(await allow(ip, "chat", 25, 150))) return json({ error: "rate_limited" }, 429);

  const msgs = await trustedHistory(body.messages);
  const last = msgs[msgs.length - 1];
  if (!last || last.role !== "user") return json({ error: "no_messages" }, 400);
  const es = isSpanish(last.content) || (body.lang === "es" && !/\b(the|you|what|how|can|want)\b/i.test(last.content));
  const voice = body.voice === true;
  const visit = typeof body.visit === "string" ? body.visit : null;
  const prev = [...msgs].reverse().find((m) => m.role === "assistant")?.content ?? "";

  const reply = async (text: string, booking: { service?: string } | null = null) => json({ text, booking, sig: await sign(text) });
  try {
    const system = SYSTEM + (voice ? "\nThis is a live voice call: answer in at most two short spoken sentences, with no lists or symbols." : "");
    const [g, answer] = await Promise.all([guard(last.content, prev), think(system, cleanHistory(msgs)).catch((e) => e as Error)]);
    if (g.attack) {
      await securityEvent(ip, "ai_attack", clean(last.content, 300), visit);
      return reply(refusal(es, voice));
    }
    if (!g.allowed) return reply(refusal(es, voice));
    if (answer instanceof Error) throw answer;
    return reply(safeReply(answer.text, es, voice), answer.booking);
  } catch (err) {
    console.error("chat", String(err));
    return json({ error: "upstream" }, 502);
  }
});
