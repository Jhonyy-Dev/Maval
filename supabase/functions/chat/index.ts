// Website assistant for maval.tech (text replies). Deploy: supabase functions deploy chat
import { cleanHistory, cors, groqReady, limited, SYSTEM, think } from "../_shared/assistant.ts";

Deno.serve(async (req) => {
  const h = cors(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...h, "Content-Type": "application/json" } });
  if (!groqReady) return json({ error: "not_configured" }, 503);
  if (limited(req, 30)) return json({ error: "rate_limited" }, 429);

  let body: { messages?: unknown; voice?: boolean };
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const msgs = cleanHistory(body.messages);
  if (!msgs.length) return json({ error: "no_messages" }, 400);
  try {
    const system = SYSTEM + (body.voice ? "\nThis is a live voice call: answer in at most two short spoken sentences, with no lists or symbols." : "");
    return json(await think(system, msgs));
  } catch (err) {
    console.error("chat", String(err));
    return json({ error: "upstream" }, 502);
  }
});
