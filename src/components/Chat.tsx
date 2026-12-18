import { useCallback, useEffect, useRef, useState } from 'react';
import { BotAvatar } from './BotAvatar';
import { Close, Mic, Minus, Phone, PhoneOff, Send } from './Icons';
import { askAssistant, requestBooking, transcribe, voiceTurn, type ChatTurn } from '../lib/api';
import { AudioQueue, unlockAudio } from '../lib/audioQueue';
import { CallMic, canRecord, record, type Recording } from '../lib/recorder';
import { chatBus } from '../lib/store';
import { ASSISTANT_VOICE, BOOKING_SERVICES, BOOKING_SLOTS, PHONE_LABEL } from '../data/content';
import type { BotState } from '../engine/bot';
import { getLang, tr, useLang } from '../lib/i18n';
import { act } from '../lib/track';

/** Spanish first, English second (follows the site language). */
const T = (es: string, en: string) => tr(en, es);
const fmtSecs = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;

type NewItem =
  | { kind: 'me' | 'bot' | 'sys'; text: string }
  | { kind: 'book'; service?: string }
  | { kind: 'voice'; url: string; text?: string; failed?: boolean }
  | { kind: 'botvoice'; text: string; url?: string; live?: boolean };
type Item = NewItem & { id: number };

const BOOK_CHIP = () => T('Agendar una llamada gratis', 'Book a free call');
const CHIPS = () => getLang() === 'es'
  ? ['¿Qué servicios ofrecen?', '¿Cuánto cuesta una página web?', BOOK_CHIP(), 'Do you speak English?']
  : ['What services do you offer?', 'How much does a website cost?', BOOK_CHIP(), '¿Hablan español?'];
const AFTER = () => [BOOK_CHIP(), T('Muéstrame sus proyectos', 'Show me your projects'), T('Quiero hablar con una persona', 'Talk to a person')];
const isEs = (s: string) => /[áéíóúñ¿¡]|hola|precio|cu[aá]nto|cita|servicio|p[aá]gina|quiero|hablan/i.test(s);

/* Used when the AI function is not deployed or unreachable. */
function localReply(q: string): { text: string; book?: boolean } {
  const s = q.toLowerCase(), es = isEs(s);
  if (/book|schedule|call|meet|appointment|person|cita|agendar|reuni|llamada|quote|cotiza/.test(s))
    return { book: true, text: es ? '¡Claro! Elige un día y una hora en la tarjeta de abajo.' : 'Sure! Pick a day and time in the card below.' };
  if (/price|cost|how much|budget|precio|cu[aá]nto|costo|presupuesto/.test(s))
    return { text: es ? 'El precio depende del alcance: páginas, funciones e integraciones. En una llamada gratis de 30 minutos te damos una cotización clara. ¿Qué tienes en mente?' : 'It depends on scope: pages, features and integrations. A free 30-minute call gets you a clear quote. What do you have in mind?' };
  if (/español|spanish|espa/.test(s)) return { text: '¡Sí! Hablamos español e inglés. ¿En qué te podemos ayudar?' };
  if (/project|proyecto|portfolio/.test(s)) {
    document.getElementById('projects')?.scrollIntoView({ behavior: 'smooth' });
    return { text: es ? 'Te llevo a nuestros proyectos. ¿Alguno se parece a lo que quieres construir?' : 'Taking you to our projects. Is any of them close to what you want to build?' };
  }
  if (/service|offer|do you|servicio|hacen/.test(s))
    return { text: es ? 'Hacemos sistemas web, páginas y tiendas online, chatbots con IA, software a medida y e-commerce. ¿Qué te gustaría construir?' : 'We build web systems, websites and online stores, AI chatbots, custom software and e-commerce. What would you like to build?' };
  if (/game|plane|interactive|juego|avi[oó]n/.test(s))
    return { text: es ? '¡Podemos crear experiencias interactivas como el juego del avión para tu marca! ¿Para qué tipo de sitio sería?' : 'We can build interactive experiences like the plane game for your brand. What kind of site is it for?' };
  return { text: es ? 'Cuéntame un poco más de tu proyecto, o reserva una llamada gratis y lo vemos juntos.' : 'Tell me a bit more about your project, or book a free call and we will go through it together.' };
}

function nextWeekdays() {
  const out: Date[] = [], d = new Date();
  d.setHours(12);
  while (out.length < 6) { d.setDate(d.getDate() + 1); const w = d.getDay(); if (w && w < 6) out.push(new Date(d)); }
  return out;
}

function BookingCard({ service, onResult }: { service?: string; onResult: (ok: boolean, name: string, summary: string) => void }) {
  const lang = useLang();
  const pre = service ? BOOKING_SERVICES[lang].find((s) => service.toLowerCase().includes(s.toLowerCase().slice(0, 5))) : undefined;
  const [svc, setSvc] = useState<string | undefined>(pre);
  const [day, setDay] = useState<string>();
  const [time, setTime] = useState<string>();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'edit' | 'sending' | 'done'>('edit');
  const days = useRef(nextWeekdays().map((d) => d.toLocaleDateString(lang === 'es' ? 'es-ES' : 'en-US', { weekday: 'short', month: 'short', day: 'numeric' }))).current;
  const ok = svc && day && time && name.trim() && /^\S+@\S+\.\S+$/.test(email.trim());
  const locked = state !== 'edit';
  const submit = async () => {
    if (!ok || locked) return;
    setState('sending');
    const summary = T(`llamada sobre ${svc} el ${day} a las ${time} (hora de Nueva York)`, `${svc} call on ${day} at ${time} (New York time)`);
    try {
      await requestBooking({ service: svc!, day: day!, time: time!, name: name.trim(), email: email.trim() });
      setState('done');
      act('booking', `Pidió una cita: ${svc}, ${day} a las ${time} (Nueva York), a nombre de ${name.trim()}`);
      onResult(true, name.trim().split(' ')[0], summary);
    } catch {
      setState('edit');
      onResult(false, name.trim().split(' ')[0], summary);
    }
  };
  const Opts = ({ list, val, set }: { list: string[]; val?: string; set: (v: string) => void }) => (
    <div className="opts">{list.map((o) => <button type="button" key={o} className="chip" aria-pressed={o === val} disabled={locked} onClick={() => set(o)}>{o}</button>)}</div>
  );
  return (
    <div className="book">
      <h4>{T('Agenda una llamada gratis de 30 minutos', 'Book a free 30-minute call')}</h4>
      <div><label>{T('¿Sobre qué es?', 'What is it about?')}</label><Opts list={BOOKING_SERVICES[lang]} val={svc} set={setSvc} /></div>
      <div><label>{T('Día', 'Day')}</label><Opts list={days} val={day} set={setDay} /></div>
      <div><label>{T('Hora (Nueva York)', 'Time (New York)')}</label><Opts list={BOOKING_SLOTS} val={time} set={setTime} /></div>
      <div><label>{T('Tu nombre', 'Your name')}<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder={T('Ana Pérez', 'Jane Smith')} disabled={locked} maxLength={120} /></label></div>
      <div><label>{T('Correo', 'Email')}<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder={T('ana@empresa.com', 'jane@company.com')} disabled={locked} maxLength={200} /></label></div>
      <button type="button" className="btn acc" disabled={!ok || locked} onClick={submit}>{state === 'sending' ? T('Enviando…', 'Sending…') : state === 'done' ? T('Solicitud enviada', 'Request sent') : T('Solicitar este horario', 'Request this slot')}</button>
      <small>{T('Confirmamos cada solicitud por correo antes de la llamada.', 'We confirm every request by email before the call.')}</small>
    </div>
  );
}

export function Chat() {
  useLang();
  const [open, setOpen] = useState(false);
  const [min, setMin] = useState(false);
  const [tease, setTease] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [chips, setChips] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const [recSecs, setRecSecs] = useState<number | null>(null);
  const [level, setLevel] = useState(0);
  const [face, setFace] = useState<BotState>('idle');
  const [call, setCall] = useState<{ on: boolean; cls: string; label: string; said: string; hint: string; typed: boolean }>({ on: false, cls: '', label: '', said: '', hint: '', typed: !canRecord });
  const idc = useRef(0);
  const hist = useRef<ChatTurn[]>([]);
  const bookOpen = useRef(false);
  const greeted = useRef(false);
  const busyRef = useRef(false);
  const callOn = useRef(false);
  const callStart = useRef(0);
  const recRef = useRef<Recording | null>(null);
  const audioRef = useRef<AudioQueue | null>(null);
  const lastLevel = useRef(0);
  const msgsRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const push = useCallback((it: NewItem) => { const id = ++idc.current; setItems((a) => [...a, { ...it, id } as Item]); return id; }, []);
  const patch = useCallback((id: number, p: { text?: string; url?: string; failed?: boolean; live?: boolean }) =>
    setItems((a) => a.map((x) => (x.id === id && (x.kind === 'voice' || x.kind === 'botvoice') ? ({ ...x, ...p } as Item) : x))), []);
  const onLevel = useCallback((v: number) => { if (Math.abs(v - lastLevel.current) > 0.06) { lastLevel.current = v; setLevel(v); } }, []);
  useEffect(() => { const m = msgsRef.current; if (m) m.scrollTop = m.scrollHeight; }, [items, busy]);

  const showBooking = useCallback((service?: string) => {
    if (bookOpen.current) return;
    bookOpen.current = true;
    push({ kind: 'book', service });
  }, [push]);

  const openChat = useCallback(() => {
    setTease(false); setOpen(true); setMin(false);
    if (!greeted.current) {
      greeted.current = true;
      act('chat', 'Abrió el chat', true);
      push({ kind: 'bot', text: T('¡Hola! Soy la asistente de Maval. Pregúntame lo que quieras sobre tu página web, app o chatbot, o te agendo una llamada gratis de 30 minutos.', "Hi! I'm Maval's assistant. Ask me anything about building your website, app or chatbot, or I can book you a free 30-minute call.") });
      setChips(CHIPS());
    }
    setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 80);
  }, [push]);

  const ask = useCallback(async (q: string, voice: boolean): Promise<string> => {
    try {
      const r = await askAssistant(hist.current.slice(-14), voice);
      if (r.booking) showBooking(r.booking.service);
      if (r.text) return r.text;
      if (r.booking) return isEs(q) || getLang() === 'es' ? 'Elige un día y una hora en la tarjeta de abajo.' : 'Pick a day and time in the card below.';
      throw new Error('empty');
    } catch {
      const l = localReply(q);
      if (l.book) showBooking();
      return l.text;
    }
  }, [showBooking]);

  /* The visitor's words (typed, or transcribed from a voice note) go to Claude with the whole conversation. */
  const reply = useCallback(async (text: string) => {
    hist.current.push({ role: 'user', content: text }); setChips([]);
    setFace('think');
    const answer = await ask(text, false);
    push({ kind: 'bot', text: answer }); hist.current.push({ role: 'assistant', content: answer });
    setChips(AFTER());
    setFace('talk');
    setTimeout(() => setFace((f) => (f === 'talk' ? 'idle' : f)), Math.min(4000, 600 + answer.length * 25));
  }, [ask, push]);

  const send = useCallback(async (text: string) => {
    if (busyRef.current || !text.trim()) return;
    busyRef.current = true; setBusy(true);
    push({ kind: 'me', text });
    act('msg', `Escribió en el chat: "${text.slice(0, 140)}"`);
    await reply(text);
    busyRef.current = false; setBusy(false);
  }, [reply, push]);

  const onBookResult = useCallback((ok: boolean, name: string, summary: string) => {
    if (ok) {
      bookOpen.current = true;
      const msg = T(`¡Gracias, ${name}! Recibimos tu solicitud: ${summary}. Te escribiremos por correo para confirmarla y enviarte el enlace de la reunión.`, `Thanks, ${name}! We received your request: ${summary}. We'll email you to confirm it and send the meeting link.`);
      push({ kind: 'bot', text: msg }); hist.current.push({ role: 'assistant', content: msg });
    } else {
      push({ kind: 'bot', text: T(`No pude enviar tu solicitud ahora. Inténtalo de nuevo en un momento o llámanos al ${PHONE_LABEL}.`, `I couldn't send your request right now. Please try again in a moment, or call us at ${PHONE_LABEL}.`) });
    }
  }, [push]);

  /* events from the rest of the page */
  useEffect(() => chatBus.on((e) => {
    openChat();
    if (e.type === 'send') setTimeout(() => send(e.text), 120);
    if (e.type === 'book' && !bookOpen.current) { push({ kind: 'me', text: T('Quiero agendar una llamada gratis', 'I want to book a free call') }); showBooking(); }
  }), [openChat, send, push, showBooking]);

  useEffect(() => {
    const t = setTimeout(() => { if (!greeted.current && !document.body.classList.contains('game-on')) setTease(true); }, 5000);
    return () => clearTimeout(t);
  }, []);

  /* ---- voice notes: record, transcribe with Groq, answer with Claude ---- */
  const startNote = async () => {
    if (!canRecord || recRef.current || busyRef.current) return;
    unlockAudio();
    try {
      const r = await record({ maxMs: 120_000 });
      recRef.current = r; setRecSecs(0);
      const t0 = Date.now(), iv = window.setInterval(() => setRecSecs(Math.floor((Date.now() - t0) / 1000)), 250);
      const blob = await r.done;
      clearInterval(iv); recRef.current = null; setRecSecs(null);
      if (blob) sendNote(blob);
    } catch {
      push({ kind: 'sys', text: T('No se pudo usar el micrófono. Revisa el permiso del navegador.', 'The microphone is not available. Check the browser permission.') });
    }
  };
  /* A voice note gets a spoken answer: the server hears, thinks and speaks in one request,
     and the first sentence starts playing while the rest is still being synthesized. */
  const sendNote = async (blob: Blob) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setFace('listen'); setChips([]);
    const id = push({ kind: 'voice', url: URL.createObjectURL(blob) });
    const q = new AudioQueue(); audioRef.current = q;
    q.onStart = () => setFace('talk');
    let got = false, heard = '', replyId = 0, answered = false;
    try {
      await voiceTurn({ audio: blob, history: hist.current, mode: 'note', voice: ASSISTANT_VOICE }, (e) => {
        got = true;
        if (e.type === 'heard' && e.text) { heard = e.text; act('voice', `Envió una nota de voz: "${heard.slice(0, 140)}"`); patch(id, { text: heard }); hist.current.push({ role: 'user', content: heard }); setFace('think'); }
        else if (e.type === 'reply' && e.text) {
          answered = true;
          replyId = push({ kind: 'botvoice', text: e.text, live: true });
          hist.current.push({ role: 'assistant', content: e.text });
          if (e.booking) showBooking(e.booking.service);
          setBusy(false);
        } else if (e.type === 'audio') q.add(e.b64);
      });
    } catch { /* falls back below */ }
    q.close();
    if (answered) {
      await q.ended;
      patch(replyId, { url: q.url(), live: false });
      setChips(AFTER());
    } else if (heard) {
      hist.current.pop(); // the spoken answer failed: answer in text instead
      await reply(heard);
    } else {
      let text = '';
      if (!got) { try { text = await transcribe(blob); } catch { /* below */ } }
      if (text) { patch(id, { text }); act('voice', `Envió una nota de voz: "${text.slice(0, 140)}"`); await reply(text); }
      else {
        patch(id, { failed: true });
        push({ kind: 'bot', text: T('No pude escuchar bien tu audio. ¿Puedes intentarlo de nuevo o escribirme?', "I couldn't hear your voice note clearly. Could you try again, or type it?") });
      }
    }
    if (audioRef.current === q) audioRef.current = null;
    setFace('idle');
    busyRef.current = false; setBusy(false);
  };

  /* ---- voice call: the mic stays open; talking over the assistant interrupts it ---- */
  const micRef = useRef<CallMic | null>(null);
  const turnRef = useRef<AbortController | null>(null);
  const cut = useRef(false); // the visitor interrupted the current turn
  const label = (cls: string, l: string, hint = '') => setCall((c) => ({ ...c, cls, label: l, hint }));
  const SPEAKING = () => T('Asistente de Maval', 'Maval Assistant');
  const CUT_HINT = () => T('Háblale cuando quieras: se calla y te escucha.', 'Talk anytime: she stops and listens.');

  /* Browser voice, only when the realistic voice cannot be reached. */
  const speak = (text: string) => new Promise<void>((res) => {
    setCall((c) => ({ ...c, said: text })); setFace('talk');
    let over = false;
    const done = () => { if (over) return; over = true; clearInterval(chk); setFace('idle'); res(); };
    const chk = window.setInterval(() => { if (cut.current || !callOn.current) { try { speechSynthesis.cancel(); } catch { /* ignore */ } done(); } }, 100);
    if (!('speechSynthesis' in window)) { setTimeout(done, Math.min(6000, text.length * 55)); return; }
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = isEs(text) || getLang() === 'es' ? 'es-US' : 'en-US';
      const female = speechSynthesis.getVoices().find((v) => v.lang.startsWith(u.lang.slice(0, 2)) && /female|mujer|paulina|monica|helena|sabina|samantha|zira|aria|jenny|google español/i.test(v.name));
      if (female) u.voice = female;
      u.onend = done; u.onerror = done;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
      setTimeout(done, 15000);
    } catch { done(); }
  });

  /* Stop the assistant at once because the visitor started talking. What they said before is kept:
     the request is cancelled only once their words are back (see callTurn). */
  const heardRef = useRef(true);
  const interrupt = () => {
    cut.current = true;
    if (heardRef.current) turnRef.current?.abort();
    audioRef.current?.stop();
    try { speechSynthesis.cancel(); } catch { /* ignore */ }
    setFace('listen');
    label('listening', T('Te escucho…', 'Listening…'));
  };

  /* One turn with the realistic voice. 'spoken' when it answered out loud (or was interrupted), 'unheard' when
     nothing understandable was said, 'failed' when the voice service could not be reached. */
  const callTurn = async (opts: { audio?: Blob; say?: string }): Promise<'spoken' | 'unheard' | 'failed'> => {
    const q = new AudioQueue(); audioRef.current = q;
    const ctl = new AbortController(); turnRef.current = ctl;
    cut.current = false;
    micRef.current?.watch(interrupt);
    heardRef.current = !opts.audio;
    const mic = micRef.current;
    q.onStart = () => { if (!cut.current) { if (mic) mic.talking = true; setFace('talk'); label('speaking', SPEAKING(), CUT_HINT()); } };
    let got = false, heardSomething = !!opts.say, text = opts.say ?? '';
    try {
      await voiceTurn({ ...opts, history: hist.current, mode: 'call', voice: ASSISTANT_VOICE, signal: ctl.signal }, (e) => {
        if (!callOn.current) return;
        if (e.type === 'heard') heardRef.current = true;
        if (cut.current) {
          // Interrupted while thinking: keep what they had said, drop the answer.
          if (e.type === 'heard' && e.text) { push({ kind: 'me', text: e.text }); hist.current.push({ role: 'user', content: e.text }); act('callsay', `Dijo en la llamada: "${e.text.slice(0, 140)}"`); }
          if (e.type === 'heard') ctl.abort();
          return;
        }
        got = true;
        if (e.type === 'heard' && e.text) {
          heardSomething = true;
          push({ kind: 'me', text: e.text }); hist.current.push({ role: 'user', content: e.text });
          act('callsay', `Dijo en la llamada: "${e.text.slice(0, 140)}"`);
          setCall((c) => ({ ...c, said: e.text }));
        } else if (e.type === 'reply' && e.text) {
          text = e.text;
          push({ kind: 'bot', text: e.text }); hist.current.push({ role: 'assistant', content: e.text });
          if (e.booking) showBooking(e.booking.service);
          setCall((c) => ({ ...c, said: e.text }));
        } else if (e.type === 'audio') q.add(e.b64);
      });
    } catch { /* aborted or failed: below */ }
    q.close();
    const done = () => { if (mic) mic.talking = false; if (audioRef.current === q) audioRef.current = null; if (turnRef.current === ctl) turnRef.current = null; };
    if (!callOn.current || cut.current) { q.stop(); done(); return 'spoken'; }
    if (q.hasAudio) { await q.ended; done(); if (!cut.current) setFace('idle'); return 'spoken'; }
    done();
    if (text) { label('speaking', SPEAKING(), CUT_HINT()); if (mic) mic.talking = true; await speak(text); if (mic) mic.talking = false; return 'spoken'; }
    return !got ? 'failed' : heardSomething ? 'failed' : 'unheard';
  };

  /* Listens for what the visitor says next, as long as the call lasts. */
  const hear = async (): Promise<Blob | null> => {
    const mic = micRef.current;
    if (!mic) return null;
    if (!cut.current) { setFace('listen'); setCall((c) => ({ ...c, cls: 'listening', label: T('Te escucho…', 'Listening…'), hint: T('Habla con naturalidad. Puedes interrumpirme cuando quieras.', 'Just talk. You can interrupt me anytime.') })); }
    cut.current = false;
    const blob = await mic.utterance();
    setLevel(0);
    return blob;
  };

  /* The call's conversation: listen, answer, repeat. */
  const loop = async () => {
    while (callOn.current) {
      const blob = await hear();
      if (!callOn.current) return;
      if (!blob) continue;
      label('', T('Pensando…', 'Thinking…')); setFace('think');
      const res = await callTurn({ audio: blob });
      if (!callOn.current) return;
      if (res === 'unheard') { label('', T('No te escuché bien, ¿me lo repites?', "I didn't catch that, could you say it again?")); continue; }
      if (res === 'failed' && !cut.current) {
        let text = ''; // the voice service failed: transcribe and answer with the browser voice
        try { text = await transcribe(blob); } catch { /* handled below */ }
        if (!callOn.current) return;
        if (text) await respond(text);
      }
    }
  };

  /* Typed lines (no microphone) and the fallback when the voice service fails. */
  const respond = async (q: string) => {
    if (!callOn.current || !q.trim()) return;
    push({ kind: 'me', text: q }); hist.current.push({ role: 'user', content: q });
    act('callsay', `Dijo en la llamada: "${q.slice(0, 140)}"`);
    setCall((c) => ({ ...c, cls: '', label: T('Pensando…', 'Thinking…'), said: q })); setFace('think');
    const a = await ask(q, true);
    if (!callOn.current) return;
    push({ kind: 'bot', text: a }); hist.current.push({ role: 'assistant', content: a });
    cut.current = false;
    micRef.current?.watch(interrupt);
    label('speaking', SPEAKING(), CUT_HINT());
    if (micRef.current) micRef.current.talking = true;
    await speak(a);
    if (micRef.current) micRef.current.talking = false;
    if (!micRef.current && callOn.current) label('', T('Tu turno', 'Your turn'), T('Escribe lo que dirías y te respondo en voz alta.', 'Type what you would say and I answer out loud.'));
  };

  const startCall = async () => {
    if (callOn.current) return;
    unlockAudio();
    openChat(); callOn.current = true; callStart.current = Date.now();
    act('call', 'Empezó una llamada de voz con la asistente');
    setCall({ on: true, cls: 'ring', label: T('Llamando a Maval Assistant…', 'Calling Maval Assistant…'), said: '', hint: '', typed: !canRecord });
    push({ kind: 'sys', text: T('Llamada de voz iniciada', 'Voice call started') });
    if (canRecord) {
      try { const m = await CallMic.open(); m.onLevel = onLevel; micRef.current = m; }
      catch { setCall((c) => ({ ...c, typed: true, hint: T('Permite el micrófono para hablar, o escribe lo que dirías.', 'Allow the microphone to talk, or type what you would say.') })); }
    }
    if (!callOn.current) { micRef.current?.close(); micRef.current = null; return; }
    const greet = T('Hola, soy la asistente de Maval. ¿En qué te puedo ayudar con tu proyecto?', "Hi, this is Maval's assistant. How can I help with your project today?");
    if ((await callTurn({ say: greet })) === 'failed' && callOn.current) await speak(greet);
    if (micRef.current) void loop();
    else if (callOn.current) label('', T('Tu turno', 'Your turn'), T('Escribe lo que dirías y te respondo en voz alta.', 'Type what you would say and I answer out loud.'));
  };
  const endCall = useCallback(() => {
    if (!callOn.current) return;
    callOn.current = false;
    const secs = Math.round((Date.now() - callStart.current) / 1000);
    act('call', `Terminó la llamada (duró ${secs >= 60 ? `${Math.floor(secs / 60)} min ${secs % 60} s` : `${secs} s`})`);
    try { speechSynthesis.cancel(); } catch { /* ignore */ }
    turnRef.current?.abort(); turnRef.current = null;
    micRef.current?.close(); micRef.current = null;
    audioRef.current?.stop(); audioRef.current = null;
    setCall({ on: false, cls: '', label: '', said: '', hint: '', typed: !canRecord }); setFace('idle'); setLevel(0);
    push({ kind: 'sys', text: T('Llamada terminada', 'Call ended') });
  }, [push]);
  /* The mic button: while the assistant talks it interrupts; while you talk it sends what you said right away. */
  const talk = () => {
    unlockAudio();
    const mic = micRef.current;
    if (!mic) return;
    if (call.cls === 'speaking' || call.label === T('Pensando…', 'Thinking…')) { mic.watch(null); interrupt(); return; }
    if (mic.recording) mic.stopUtterance();
  };
  useEffect(() => () => { micRef.current?.close(); }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !open || document.body.classList.contains('game-on') || document.querySelector('dialog[open]')) return;
      if (callOn.current) endCall(); else setMin(true);
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [open, endCall]);

  const close = () => { endCall(); setOpen(false); };

  return (
    <>
      {tease && !open && (
        <div className="tease" onClick={openChat}>
          <b>{T('¡Hola! Soy la asistente de Maval.', "Hi! I'm Maval's assistant.")}</b>{T('¿Preguntas sobre tu proyecto? También te puedo agendar una llamada gratis.', 'Questions about your project? I can also book you a free call.')}
          <button className="x" aria-label={T('Cerrar', 'Dismiss')} onClick={(e) => { e.stopPropagation(); setTease(false); }}><Close width={16} height={16} /></button>
        </div>
      )}
      {!open && (
        <button className="launch" onClick={openChat} aria-label={T('Abrir el chat con la asistente de Maval', 'Open chat with Maval assistant')}>
          <BotAvatar state={face} /><span className="bd" />
        </button>
      )}
      {open && (
        <div className={`chat${min ? ' min' : ''}`} role="dialog" aria-label={T('Asistente de Maval', 'Maval assistant')}>
          <div className="ch-head" onClick={(e) => { if (min && !(e.target as HTMLElement).closest('button')) setMin(false); }}>
            <span className="ch-av"><BotAvatar state={call.on ? 'idle' : face} /></span>
            <span className="ch-name"><b>{T('Asistente de Maval', 'Maval Assistant')}</b><span>{busy ? T('Escribiendo…', 'Typing…') : T('En línea · responde al instante', 'Online · replies instantly')}</span></span>
            <button className="ib" onClick={(e) => { e.stopPropagation(); startCall(); }} aria-label={T('Iniciar una llamada de voz', 'Start a voice call')}><Phone /></button>
            <button className="ib" onClick={(e) => { e.stopPropagation(); setMin((m) => !m); }} aria-label={min ? T('Expandir chat', 'Expand chat') : T('Minimizar chat', 'Minimize chat')}><Minus /></button>
            <button className="ib" onClick={(e) => { e.stopPropagation(); close(); }} aria-label={T('Cerrar chat', 'Close chat')}><Close /></button>
          </div>
          <div className="msgs" ref={msgsRef} aria-live="polite">
            {items.map((it) => it.kind === 'book'
              ? <BookingCard key={it.id} service={it.service} onResult={onBookResult} />
              : it.kind === 'botvoice'
                ? <div key={it.id} className="m bot voice">
                    {it.url ? <audio controls preload="auto" src={it.url} /> : it.live ? <span className="wave" aria-label={T('Hablando', 'Speaking')}><i /><i /><i /><i /><i /></span> : null}
                    <span className="tr">{it.text}</span>
                  </div>
              : it.kind === 'voice'
                ? <div key={it.id} className="m me voice">
                    <audio controls preload="metadata" src={it.url} />
                    <span className="tr">{it.failed ? T('No se pudo transcribir', 'Could not transcribe') : it.text ?? T('Transcribiendo…', 'Transcribing…')}</span>
                  </div>
                : <div key={it.id} className={`m ${it.kind}`}>{it.text}</div>)}
            {busy && <div className="m bot"><span className="typing" aria-label={T('Escribiendo', 'Typing')}><i /><i /><i /></span></div>}
          </div>
          <div className="chips">
            {chips.map((c) => (
              <button key={c} className="chip" type="button" onClick={() => {
                if (c === BOOK_CHIP()) { push({ kind: 'me', text: c }); act('click', 'Pidió agendar una llamada desde el chat'); showBooking(); } else send(c);
              }}>{c}</button>
            ))}
          </div>
          {recSecs !== null ? (
            <div className="comp rec" role="group" aria-label={T('Grabando nota de voz', 'Recording a voice note')}>
              <button type="button" className="ib" onClick={() => recRef.current?.cancel()} aria-label={T('Descartar audio', 'Discard voice note')}><Close /></button>
              <span className="rec-t"><i />{T('Grabando', 'Recording')} {fmtSecs(recSecs)}</span>
              <button type="button" className="ib send" onClick={() => recRef.current?.stop()} aria-label={T('Enviar audio', 'Send voice note')}><Send /></button>
            </div>
          ) : (
            <form className="comp" onSubmit={(e) => { e.preventDefault(); const v = input.trim(); if (!v || busy) return; setInput(''); send(v); }}>
              <textarea ref={inputRef} rows={1} value={input} placeholder={T('Escribe un mensaje…', 'Write a message…')} aria-label={T('Mensaje', 'Message')} maxLength={1500}
                onChange={(e) => { setInput(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(110, e.target.scrollHeight) + 'px'; }}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
              {canRecord && !input.trim()
                ? <button type="button" className="ib send" onClick={startNote} disabled={busy || call.on} aria-label={T('Grabar nota de voz', 'Record a voice note')}><Mic /></button>
                : <button type="submit" className="ib send" aria-label={T('Enviar', 'Send')}><Send /></button>}
            </form>
          )}
          {call.on && (
            <div className={`call ${call.cls}`}>
              <div className="orb" style={{ '--lv': level } as React.CSSProperties}><BotAvatar state={face} level={call.cls === 'listening' ? 0.3 + level : 1} /></div>
              <div className="st">{call.label}</div>
              <div className="said">{call.said}</div>
              {call.typed && <CallForm onSay={respond} />}
              <div className="ctl">
                {canRecord && <button className={`talk${call.cls === 'listening' ? ' on' : ''}`} onClick={talk} aria-label={call.cls === 'listening' ? T('Ya terminé de hablar', "I'm done talking") : call.cls === 'speaking' ? T('Interrumpir a la asistente', 'Interrupt the assistant') : T('Micrófono abierto', 'Microphone on')}><Mic /></button>}
                <button className="end" onClick={endCall} aria-label={T('Colgar', 'End call')}><PhoneOff /></button>
              </div>
              <p className="hint">{call.hint}</p>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function CallForm({ onSay }: { onSay: (s: string) => void }) {
  useLang();
  const [v, setV] = useState('');
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onSay(v.trim()); setV(''); } }}>
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder={T('Escribe lo que dirías…', "Type what you'd say…")} aria-label={T('Lo que dirías', 'What you would say')} />
      <button>{T('Decir', 'Say')}</button>
    </form>
  );
}
