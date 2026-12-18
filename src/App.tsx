import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { Hero } from './components/Hero';
import { Projects } from './components/Projects';
import { Chat } from './components/Chat';
import { Board, Checklist, Contact, Footer, Nav, Services, Testimonials, Ticker } from './components/Sections';
import { reducedMotion, store } from './lib/store';
import { startTracking } from './lib/track';

/* Page-wide particle dust: one small tile drawn once per theme. */
function dustTile(dark: boolean) {
  const c = document.createElement('canvas');
  c.width = c.height = 520;
  const g = c.getContext('2d')!;
  const ink = dark ? '255,255,255' : '11,11,13';
  for (let i = 0; i < 150; i++) {
    g.fillStyle = `rgba(${ink},${(dark ? 0.08 : 0.06) + Math.random() * (dark ? 0.28 : 0.12)})`;
    const s = Math.random() < 0.08 ? 1.6 : 0.6 + Math.random() * 0.7;
    g.fillRect(Math.random() * 520, Math.random() * 520, s, s);
  }
  return `url(${c.toDataURL('image/png')})`;
}

export default function App() {
  const root = document.documentElement;
  const [dark, setDark] = useState(() => root.dataset.mode !== 'light');

  useEffect(() => {
    root.style.setProperty('--dust-img', dustTile(dark));
  }, [dark, root]);

  useEffect(() => { startTracking(); }, []);

  const toggle = (e: React.MouseEvent) => {
    const next = dark ? 'light' : 'dark';
    const apply = () => flushSync(() => { root.dataset.mode = next; store.set('maval-mode', next); setDark(!dark); });
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
    if (!doc.startViewTransition || reducedMotion()) { apply(); return; }
    const x = e.clientX || innerWidth - 60, y = e.clientY || 36;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    doc.startViewTransition(apply).ready.then(() => {
      root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 700, easing: 'cubic-bezier(.16,1,.3,1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(() => {});
  };

  return (
    <>
      <div className="dust" aria-hidden="true" />
      <Nav dark={dark} onToggle={toggle} />
      <main id="top">
        <Hero dark={dark} />
        <Ticker />
        <Projects />
        <Board />
        <Checklist />
        <Services />
        <Testimonials />
        <Contact />
      </main>
      <Footer />
      <Chat />
    </>
  );
}
