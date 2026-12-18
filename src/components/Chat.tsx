import { useCallback, useEffect, useRef, useState } from 'react';
import { BotAvatar } from './BotAvatar';
import { Close, Mic, Minus, Phone, PhoneOff, Send } from './Icons';
import { askAssistant, requestBooking, type ChatTurn } from '../lib/api';
import { chatBus } from '../lib/store';
import { BOOKING_SERVICES, BOOKING_SLOTS, PHONE_LABEL } from '../data/content';
import type { BotState } from '../engine/bot';

/* ---- Web Speech API (Chrome, Edge, Safari) ---- */
interface Recog {
  lang: string; interimResults: boolean; continuous: boolean;
  start(): void; stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
}
const SR = (window as unknown as { SpeechRecognition?: new () => Recog; webkitSpeechRecognition?: new () => Recog }).SpeechRecognition
  ?? (window as unknown as { webkitSpeechRecognition?: new () => Recog }).webkitSpeechRecognition;
const speechLang = () => (navigator.language?.toLowerCase().startsWith('es') ? 'es-ES' : 'en-US');

type NewItem = { kind: 'me' | 'bot' | 'sys'; text: string } | { kind: 'book'; service?: string };
type Item = NewItem & { id: number };

const CHIPS = ['What services do you offer?', 'How much does a website cost?', 'Book a free call', '¿Hablan español?'];
const AFTER = ['Book a free call', 'Show me your projects', 'Talk to a person'];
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
  const pre = service ? BOOKING_SERVICES.find((s) => service.toLowerCase().includes(s.toLowerCase().slice(0, 5))) : undefined;
  const [svc, setSvc] = useState<string | undefined>(pre);
  const [day, setDay] = useState<string>();
  const [time, setTime] = useState<string>();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'edit' | 'sending' | 'done'>('edit');
  const days = useRef(nextWeekdays().map((d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }))).current;
  const ok = svc && day && time && name.trim() && /^\S+@\S+\.\S+$/.test(email.trim());
  const locked = state !== 'edit';
  const submit = async () => {
    if (!ok || locked) return;
    setState('sending');
    const summary = `${svc} call on ${day} at ${time} (New York time)`;
    try {
      await requestBooking({ service: svc!, day: day!, time: time!, name: name.trim(), email: email.trim() });
      setState('done');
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
      <h4>Book a free 30-minute call</h4>
      <div><label>What is it about?</label><Opts list={BOOKING_SERVICES} val={svc} set={setSvc} /></div>
      <div><label>Day</label><Opts list={days} val={day} set={setDay} /></div>
      <div><label>Time (New York)</label><Opts list={BOOKING_SLOTS} val={time} set={setTime} /></div>
      <div><label>Your name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Jane Smith" disabled={locked} maxLength={120} /></label></div>
      <div><label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="jane@company.com" disabled={locked} maxLength={200} /></label></div>
      <button type="button" className="btn acc" disabled={!ok || locked} onClick={submit}>{state === 'sending' ? 'Sending…' : state === 'done' ? 'Request sent' : 'Request this slot'}</button>
      <small>We confirm every request by email before the call.</small>
    </div>
  );
}

export function Chat() {
  const [open, setOpen] = useState(false);
  const [min, setMin] = useState(false);
  const [tease, setTease] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [chips, setChips] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const [mic, setMic] = useState(false);
  const [face, setFace] = useState<BotState>('idle');
  const [call, setCall] = useState<{ on: boolean; cls: string; label: string; said: string; hint: string }>({ on: false, cls: '', label: '', said: '', hint: '' });
  const idc = useRef(0);
  const hist = useRef<ChatTurn[]>([]);
  const bookOpen = useRef(false);
  const greeted = useRef(false);
  const busyRef = useRef(false);
  const callOn = useRef(false);
  const recog = useRef<Recog | null>(null);
  const msgsRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const push = useCallback((it: NewItem) => setItems((a) => [...a, { ...it, id: ++idc.current }]), []);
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
      push({ kind: 'bot', text: "Hi! I'm Maval's assistant. Ask me anything about building your website, app or chatbot, or I can book you a free 30-minute call." });
      setChips(CHIPS);
    }
    setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 80);
  }, [push]);

  const ask = useCallback(async (q: string, voice: boolean): Promise<string> => {
    try {
      const r = await askAssistant(hist.current.slice(-14), voice);
      if (r.booking) showBooking(r.booking.service);
      if (r.text) return r.text;
      if (r.booking) return isEs(q) ? 'Elige un día y una hora en la tarjeta de abajo.' : 'Pick a day and time in the card below.';
      throw new Error('empty');
    } catch {
      const l = localReply(q);
      if (l.book) showBooking();
      return l.text;
    }
  }, [showBooking]);

  const send = useCallback(async (text: string) => {
    if (busyRef.current || !text.trim()) return;
    busyRef.current = true; setBusy(true); setFace('think');
    push({ kind: 'me', text }); hist.current.push({ role: 'user', content: text }); setChips([]);
    const reply = await ask(text, false);
    push({ kind: 'bot', text: reply }); hist.current.push({ role: 'assistant', content: reply });
    setChips(AFTER);
    busyRef.current = false; setBusy(false); setFace('talk');
    setTimeout(() => setFace((f) => (f === 'talk' ? 'idle' : f)), Math.min(4000, 600 + reply.length * 25));
  }, [ask, push]);

  const onBookResult = useCallback((ok: boolean, name: string, summary: string) => {
    if (ok) {
      bookOpen.current = true;
      const msg = `Thanks, ${name}! We received your request: ${summary}. We'll email you to confirm it and send the meeting link.`;
      push({ kind: 'bot', text: msg }); hist.current.push({ role: 'assistant', content: msg });
    } else {
      push({ kind: 'bot', text: `I couldn't send your request right now. Please try again in a moment, or call us at ${PHONE_LABEL}.` });
    }
  }, [push]);

  /* events from the rest of the page */
  useEffect(() => chatBus.on((e) => {
    openChat();
    if (e.type === 'send') setTimeout(() => send(e.text), 120);
    if (e.type === 'book' && !bookOpen.current) { push({ kind: 'me', text: 'I want to book a free call' }); showBooking(); }
  }), [openChat, send, push, showBooking]);

  useEffect(() => {
    const t = setTimeout(() => { if (!greeted.current && !document.body.classList.contains('game-on')) setTease(true); }, 5000);
    return () => clearTimeout(t);
  }, []);

  /* ---- dictation in the composer ---- */
  const toggleMic = () => {
    if (!SR) return;
    if (mic) { recog.current?.stop(); return; }
    const r = new SR(); r.lang = speechLang(); r.interimResults = true; r.continuous = false;
    const base = input.trim();
    r.onresult = (e) => { let s = ''; for (let i = 0; i < e.results.length; i++) s += e.results[i][0].transcript; setInput((base + ' ' + s).trim()); };
    r.onend = () => setMic(false); r.onerror = () => setMic(false);
    recog.current = r; setMic(true); r.start();
  };

  /* ---- voice call ---- */
  const speak = (text: string) => new Promise<void>((res) => {
    setCall((c) => ({ ...c, said: text })); setFace('talk');
    const done = () => { setFace('idle'); res(); };
    if (!('speechSynthesis' in window)) { setTimeout(done, Math.min(6000, text.length * 55)); return; }
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = isEs(text) ? 'es-ES' : 'en-US';
      u.onend = done; u.onerror = done;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
      setTimeout(done, 15000);
    } catch { done(); }
  });
  const readyToTalk = () => setCall((c) => ({ ...c, cls: '', label: SR ? 'Tap the mic and talk' : 'Your turn', hint: SR ? 'Tap the mic, speak, then tap again to send.' : 'Voice input is not available in this browser: type what you would say and the assistant answers out loud.' }));
  const respond = async (q: string) => {
    if (!callOn.current || !q.trim()) { if (callOn.current) readyToTalk(); return; }
    push({ kind: 'me', text: q }); hist.current.push({ role: 'user', content: q });
    setCall((c) => ({ ...c, cls: '', label: 'Thinking…', said: '' })); setFace('think');
    const a = await ask(q, true);
    if (!callOn.current) return;
    push({ kind: 'bot', text: a }); hist.current.push({ role: 'assistant', content: a });
    setCall((c) => ({ ...c, cls: 'speaking', label: 'Maval Assistant' }));
    await speak(a);
    if (callOn.current) readyToTalk();
  };
  const startCall = async () => {
    if (callOn.current) return;
    openChat(); callOn.current = true;
    setCall({ on: true, cls: 'ring', label: 'Calling Maval Assistant…', said: '', hint: '' });
    push({ kind: 'sys', text: 'Voice call started' });
    await new Promise((r) => setTimeout(r, 1300));
    if (!callOn.current) return;
    setCall((c) => ({ ...c, cls: 'speaking', label: 'Maval Assistant' }));
    await speak("Hi, this is Maval's assistant. How can I help with your project today?");
    if (callOn.current) readyToTalk();
  };
  const endCall = useCallback(() => {
    if (!callOn.current) return;
    callOn.current = false;
    try { speechSynthesis.cancel(); } catch { /* ignore */ }
    recog.current?.stop();
    setCall({ on: false, cls: '', label: '', said: '', hint: '' }); setFace('idle');
    push({ kind: 'sys', text: 'Call ended' });
  }, [push]);
  const talk = () => {
    if (!SR) return;
    if (call.cls === 'listening') { recog.current?.stop(); return; }
    try { speechSynthesis.cancel(); } catch { /* ignore */ }
    const r = new SR(); r.lang = speechLang(); r.interimResults = true; r.continuous = false;
    let heard = '';
    r.onresult = (e) => { let s = ''; for (let i = 0; i < e.results.length; i++) s += e.results[i][0].transcript; heard = s; setCall((c) => ({ ...c, said: s })); };
    r.onend = () => { setFace('idle'); respond(heard); };
    r.onerror = () => setCall((c) => ({ ...c, hint: 'The microphone was not allowed. You can keep typing in the chat.' }));
    recog.current = r;
    setCall((c) => ({ ...c, cls: 'listening', label: 'Listening…', said: '' })); setFace('listen');
    r.start();
  };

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
          <b>Hi! I'm Maval's assistant.</b>Questions about your project? I can also book you a free call.
          <button className="x" aria-label="Dismiss" onClick={(e) => { e.stopPropagation(); setTease(false); }}><Close width={16} height={16} /></button>
        </div>
      )}
      {!open && (
        <button className="launch" onClick={openChat} aria-label="Open chat with Maval assistant">
          <BotAvatar state={face} /><span className="bd" />
        </button>
      )}
      {open && (
        <div className={`chat${min ? ' min' : ''}`} role="dialog" aria-label="Maval assistant">
          <div className="ch-head" onClick={(e) => { if (min && !(e.target as HTMLElement).closest('button')) setMin(false); }}>
            <span className="ch-av"><BotAvatar state={call.on ? 'idle' : face} /></span>
            <span className="ch-name"><b>Maval Assistant</b><span>{busy ? 'Typing…' : 'Online · replies instantly'}</span></span>
            <button className="ib" onClick={(e) => { e.stopPropagation(); startCall(); }} aria-label="Start a voice call"><Phone /></button>
            <button className="ib" onClick={(e) => { e.stopPropagation(); setMin((m) => !m); }} aria-label={min ? 'Expand chat' : 'Minimize chat'}><Minus /></button>
            <button className="ib" onClick={(e) => { e.stopPropagation(); close(); }} aria-label="Close chat"><Close /></button>
          </div>
          <div className="msgs" ref={msgsRef} aria-live="polite">
            {items.map((it) => it.kind === 'book'
              ? <BookingCard key={it.id} service={it.service} onResult={onBookResult} />
              : <div key={it.id} className={`m ${it.kind}`}>{it.text}</div>)}
            {busy && <div className="m bot"><span className="typing" aria-label="Typing"><i /><i /><i /></span></div>}
          </div>
          <div className="chips">
            {chips.map((c) => (
              <button key={c} className="chip" type="button" onClick={() => {
                if (c === 'Book a free call') { push({ kind: 'me', text: c }); showBooking(); } else send(c);
              }}>{c}</button>
            ))}
          </div>
          <form className="comp" onSubmit={(e) => { e.preventDefault(); const v = input.trim(); if (!v || busy) return; setInput(''); send(v); }}>
            <textarea ref={inputRef} rows={1} value={input} placeholder="Write a message…" aria-label="Message" maxLength={1500}
              onChange={(e) => { setInput(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(110, e.target.scrollHeight) + 'px'; }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
            {SR && <button type="button" className={`ib mic${mic ? ' on' : ''}`} onClick={toggleMic} aria-label={mic ? 'Stop dictation' : 'Dictate'}><Mic /></button>}
            <button type="submit" className="ib send" aria-label="Send"><Send /></button>
          </form>
          {call.on && (
            <div className={`call ${call.cls}`}>
              <div className="orb"><BotAvatar state={face} level={1} /></div>
              <div className="st">{call.label}</div>
              <div className="said">{call.said}</div>
              {!SR && <CallForm onSay={respond} />}
              <div className="ctl">
                {SR && <button className={`talk${call.cls === 'listening' ? ' on' : ''}`} onClick={talk} aria-label="Tap to talk"><Mic /></button>}
                <button className="end" onClick={endCall} aria-label="End call"><PhoneOff /></button>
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
  const [v, setV] = useState('');
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onSay(v.trim()); setV(''); } }}>
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Type what you'd say…" aria-label="What you would say" />
      <button>Say</button>
    </form>
  );
}
