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
  if (!r.ok) throw new Error(`comment ${r.status}`);
  const rows = (await r.json()) as CommentRow[];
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
    body: JSON.stringify({ ...b, timezone: 'America/New_York' }),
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
}

/* Calls the `chat` Edge Function (supabase/functions/chat). Throws when it is not deployed, so the widget can fall back. */
export async function askAssistant(messages: ChatTurn[], voice: boolean): Promise<ChatReply> {
  if (!backendReady) throw new Error('backend not configured');
  const r = await fetch(`${URL_}/functions/v1/chat`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ messages, voice }),
  });
  if (!r.ok) throw new Error(`chat ${r.status}`);
  return r.json();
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
