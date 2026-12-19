import { visitId } from './track';
import { getLang } from './i18n';
/* Talks to Supabase over its REST endpoints with plain fetch (no 45 KB client library). */
const URL_ = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '');
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const backendReady = Boolean(URL_ && KEY);

function headers(extra: Record<string, string> = {}) {
  return { apikey: KEY ?? '', Authorization: `Bearer ${KEY ?? ''}`, 'Content-Type': 'application/json', ...extra };
}

export interface CommentRow {
  id: number;
  project_id: string;
  user_name: string;
  content: string;
  created_at: string;
}

export async function fetchComments(projectId: string): Promise<CommentRow[]> {
  if (!backendReady) return [];
  const q = new URLSearchParams({ select: '*', project_id: `eq.${projectId}`, order: 'created_at.desc' });
  const r = await fetch(`${URL_}/rest/v1/comments?${q}`, { headers: headers() });
  if (!r.ok) throw new Error(`comments ${r.status}`);
  return r.json();
}

export async function addComment(projectId: string, content: string): Promise<CommentRow> {
  if (!backendReady) throw new Error('backend not configured');
  const r = await fetch(`${URL_}/rest/v1/comments`, {
    method: 'POST',
    headers: headers({ Prefer: 'return=representation' }),
    body: JSON.stringify({ project_id: projectId, user_name: 'Usuario Anónimo', content }),
  });
  if (!r.ok) {
    const m = ((await r.json().catch(() => ({}))) as { message?: string }).message ?? '';
    throw new Error(/links_not_allowed/.test(m) ? 'links' : /rate_limited/.test(m) ? 'rate' : `comment ${r.status}`);
  }
  const rows = (await r.json()) as CommentRow[];
  if (!rows[0]) throw new Error('blocked'); // the database refused it: links, code or too many in a row
  return rows[0];
}

export interface BookingRequest {
  service: string;
  day: string;
  time: string;
  name: string;
  email: string;
}

export async function requestBooking(b: BookingRequest): Promise<void> {
  if (!backendReady) throw new Error('backend not configured');
  const r = await fetch(`${URL_}/rest/v1/bookings`, {
    method: 'POST',
    headers: headers({ Prefer: 'return=minimal' }),
    body: JSON.stringify({ ...b, timezone: 'America/New_York', visit_id: visitId() || null, lang: getLang() }),
  });
  if (!r.ok) throw new Error(`booking ${r.status}`);
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}
export interface ChatReply {
  text: string;
  booking: { service?: string } | null;
  sig?: string;
}

/* The server signs every reply it gives; only signed replies count as history on the next request,
   so nobody can slip invented "assistant" lines into the conversation. */
const sigs = new Map<string, string>();
const remember = (text?: string, sig?: string) => { if (text && sig) { sigs.set(text, sig); if (sigs.size > 60) sigs.delete(sigs.keys().next().value as string); } };
const withSigs = (turns: ChatTurn[]) => turns.map((t) => (t.role === 'assistant' ? { ...t, sig: sigs.get(t.content) } : t));

/* Calls the `chat` Edge Function (supabase/functions/chat). Throws when it is not deployed, so the widget can fall back. */
export async function askAssistant(messages: ChatTurn[], voice: boolean): Promise<ChatReply> {
  if (!backendReady) throw new Error('backend not configured');
  const r = await fetch(`${URL_}/functions/v1/chat`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ messages: withSigs(messages), voice, lang: getLang(), visit: visitId() || undefined }),
  });
  if (!r.ok) throw new Error(`chat ${r.status}`);
  const reply = (await r.json()) as ChatReply;
  remember(reply.text, reply.sig);
  return reply;
}

/* Sends a recorded voice note to the `transcribe` Edge Function (Groq Whisper) and returns the text. */
export async function transcribe(audio: Blob): Promise<string> {
  if (!backendReady) throw new Error('backend not configured');
  const ext = audio.type.includes('mp4') ? 'm4a' : audio.type.includes('ogg') ? 'ogg' : 'webm';
  const form = new FormData();
  form.append('audio', audio, `voice.${ext}`);
  const r = await fetch(`${URL_}/functions/v1/transcribe`, {
    method: 'POST',
    headers: { apikey: KEY ?? '', Authorization: `Bearer ${KEY ?? ''}` },
    body: form,
  });
  if (!r.ok) throw new Error(`transcribe ${r.status}`);
  return ((await r.json()) as { text: string }).text;
}

export type VoiceEvent =
  | { type: 'heard'; text: string }
  | { type: 'reply'; text: string; booking: { service?: string } | null; sig?: string }
  | { type: 'audio'; i: number; b64: string }
  | { type: 'error'; stage: 'listen' | 'think' | 'speak' }
  | { type: 'done' };

/* One voice turn on the `voice` Edge Function: hear, think and speak, streamed back sentence by sentence. */
export async function voiceTurn(
  opts: { audio?: Blob; say?: string; history?: ChatTurn[]; mode: 'note' | 'call'; voice?: string; signal?: AbortSignal },
  onEvent: (e: VoiceEvent) => void,
): Promise<void> {
  if (!backendReady) throw new Error('backend not configured');
  const form = new FormData();
  if (opts.audio) {
    const ext = opts.audio.type.includes('mp4') ? 'm4a' : opts.audio.type.includes('ogg') ? 'ogg' : 'webm';
    form.append('audio', opts.audio, `voice.${ext}`);
  }
  if (opts.say) form.append('say', opts.say);
  form.append('history', JSON.stringify(withSigs((opts.history ?? []).slice(-14))));
  if (visitId()) form.append('visit', visitId());
  form.append('mode', opts.mode);
  if (opts.voice) form.append('voice', opts.voice);
  form.append('lang', getLang());
  const r = await fetch(`${URL_}/functions/v1/voice`, {
    method: 'POST',
    headers: { apikey: KEY ?? '', Authorization: `Bearer ${KEY ?? ''}` },
    body: form,
    signal: opts.signal,
  });
  if (!r.ok || !r.body) throw new Error(`voice ${r.status}`);
  const reader = r.body.getReader(), dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) { const e = JSON.parse(line) as VoiceEvent; if (e.type === 'reply') remember(e.text, e.sig); onEvent(e); }
    }
    if (done) break;
  }
}
