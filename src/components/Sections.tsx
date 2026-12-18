import { useEffect, useRef } from 'react';
import { Arrow, Check, Logo, Moon, Phone, Plane, Spark, Sun } from './Icons';
import { PersonAvatar } from './Avatar';
import { ManhattanMap } from './ManhattanMap';
import { BOARD_ROWS, PHONE, PHONE_LABEL, REASONS, SERVICES, TESTIMONIALS, TICKER } from '../data/content';
import { chatBus, reducedMotion } from '../lib/store';

const book = () => chatBus.emit({ type: 'book' });

export function Nav({ dark, onToggle }: { dark: boolean; onToggle: (e: React.MouseEvent) => void }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const on = () => ref.current?.classList.toggle('solid', scrollY > 40);
    addEventListener('scroll', on, { passive: true });
    on();
    return () => removeEventListener('scroll', on);
  }, []);
  return (
    <header className="nav" ref={ref}>
      <div className="wrap">
        <a className="brand" href="#top" aria-label="Maval home"><Logo />Maval</a>
        <ul>
          <li><a href="#projects">Projects</a></li>
          <li><a href="#why">Why us</a></li>
          <li><a href="#services">Services</a></li>
          <li><a href="#contact">Contact</a></li>
        </ul>
        <button className="tgl" onClick={onToggle} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>
          {dark ? <Sun /> : <Moon />}
        </button>
        <button className="btn acc" onClick={book}>Book a call</button>
      </div>
    </header>
  );
}

export function Ticker() {
  const items = [...TICKER, ...TICKER];
  return (
    <div className="tick" aria-hidden="true">
      <div className="tr">
        {items.map((it, i) => (
          <span key={i}>{it.outline ? <em>{it.t}</em> : it.t}<Spark /></span>
        ))}
      </div>
    </div>
  );
}

const CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+';
const Cells = ({ s }: { s: string }) => (
  <>{[...s].map((c, i) => <i key={i} data-c={c}>{c === ' ' ? ' ' : c}</i>)}</>
);

export function Board() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const timers: number[] = [];
    const io = new IntersectionObserver((es) => {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      if (reducedMotion()) return;
      el.querySelectorAll<HTMLElement>('.flap i').forEach((cell, k) => {
        const fin = cell.dataset.c ?? '';
        if (fin === ' ') return;
        let n = 6 + Math.floor(Math.random() * 12) + (k % 8);
        const iv = window.setInterval(() => {
          if (--n <= 0) { cell.textContent = fin; clearInterval(iv); }
          else cell.textContent = CH[Math.floor(Math.random() * CH.length)];
        }, 55);
        timers.push(iv);
      });
    }, { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); timers.forEach(clearInterval); };
  }, []);
  return (
    <section className="board-s" aria-labelledby="bh">
      <div className="wrap">
        <div className="board" ref={ref}>
          <div className="board-h"><h2 id="bh">Maval in numbers</h2><span className="lbl">UPDATED 2026</span></div>
          <div className="brow hd" aria-hidden="true"><span className="code">CODE</span><span>METRIC</span><span>COUNT</span><span className="stc">STATUS</span></div>
          {BOARD_ROWS.map((r) => (
            <div className="brow" key={r[0]}>
              <span className="code">{r[0]}</span>
              <span className="flap lab" aria-label={r[1]}><Cells s={r[1]} /></span>
              <span className="plain">{r[1]}</span>
              <span className="flap num" aria-label={r[2]}><Cells s={r[2]} /></span>
              <span className="flap st stc" aria-label={r[3]}><Cells s={r[3]} /></span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Checklist() {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -30% 0px' });
    ref.current!.querySelectorAll('li').forEach((li) => io.observe(li));
    return () => io.disconnect();
  }, []);
  return (
    <section id="why">
      <div className="wrap ck">
        <div className="side">
          <h2>Why work with us?</h2>
          <p>We combine expertise, innovation, and dedication to deliver exceptional results for every project.</p>
          <button className="btn acc" onClick={book}>Book a free consultation</button>
        </div>
        <ul className="items" ref={ref}>
          {REASONS.map(([t, d]) => (
            <li key={t}>
              <span className="cbox"><Check /></span>
              <div>
                <div className="it-h"><h3>{t}</h3><span className="dots" /><span className="st">CHECKED</span></div>
                <p>{d}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Services() {
  const passes = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const pad = () => {
      const h = head.current!, p = passes.current!;
      const w = h.getBoundingClientRect().left + parseFloat(getComputedStyle(h).paddingLeft);
      p.style.paddingInline = w + 'px';
      p.style.scrollPaddingInline = w + 'px';
    };
    pad();
    addEventListener('resize', pad);
    return () => removeEventListener('resize', pad);
  }, []);
  const step = (d: number) => {
    const p = passes.current!, card = p.querySelector<HTMLElement>('.pass');
    if (card) p.scrollBy({ left: d * (card.offsetWidth + 22), behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  return (
    <section className="svc" id="services">
      <div className="wrap svc-h" ref={head}>
        <div><h2>Our Services</h2><p>Digital solutions for your business. Pick a destination and we fly you there.</p></div>
        <div className="arrows">
          <button onClick={() => step(-1)} aria-label="Previous service"><Arrow className="flip" /></button>
          <button onClick={() => step(1)} aria-label="Next service"><Arrow /></button>
        </div>
      </div>
      <div className="passes" ref={passes} tabIndex={0} aria-label="Services, scroll sideways"
        onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); step(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); } }}>
        {SERVICES.map((s, i) => (
          <article className="pass" key={s.code}>
            <div className="pmain">
              <div className="route">
                <div><span className="lbl">FROM</span><b>IDEA</b></div>
                <span className="path"><Plane /></span>
                <div><span className="lbl">TO</span><b>{s.code}</b></div>
              </div>
              <h3>{s.title}</h3>
              <p>{s.description}</p>
              <div className="meta">{s.meta.map(([k, v]) => <div key={k}><span className="lbl">{k.toUpperCase()}</span>{v}</div>)}</div>
            </div>
            <div className="stub">
              <span className="lbl">GATE {String(i + 1).padStart(2, '0')}</span>
              <span className="code">{s.code}</span>
              <span className="bars" />
              <button onClick={() => chatBus.emit({ type: 'send', text: `Tell me more about your ${s.title.toLowerCase()} service.` })}>Ask about it</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Testimonials() {
  const Row = ({ hidden }: { hidden?: boolean }) => (
    <>
      {TESTIMONIALS.map((q) => (
        <figure className="q" key={q.name + (hidden ? '-h' : '')} aria-hidden={hidden || undefined}>
          <blockquote>{q.quote}</blockquote>
          <figcaption>
            <PersonAvatar seed={q.name} gender={q.gender} size={46} />
            <div><b>{q.name}</b><span className="role">{q.role}</span></div>
          </figcaption>
        </figure>
      ))}
    </>
  );
  return (
    <section id="clients">
      <div className="wrap tst-h"><h2>What our clients say</h2><p>Businesses and entrepreneurs trust us.</p></div>
      <div className="marq" tabIndex={0} aria-label="Client testimonials, hover or focus to pause">
        <div className="mt"><Row /><Row hidden /></div>
      </div>
    </section>
  );
}

export function Contact() {
  return (
    <section id="contact" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <div className="cta">
          <div>
            <h2>Ready for take-off?</h2>
            <p>Tell us what you want to build. The first 30-minute call is free, and you leave with a clear flight plan.</p>
            <div className="row">
              <button className="btn acc" onClick={book}>Book a free call</button>
              <a className="btn ghost" href={`tel:${PHONE}`}><Phone />{PHONE_LABEL}</a>
            </div>
            <div className="addr">
              <div><span className="lbl">BASED IN</span>Manhattan, New York</div>
              <div><span className="lbl">WORKING</span>With clients worldwide</div>
            </div>
          </div>
          <ManhattanMap />
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer>
      <div className="wrap">
        <div className="foot">
          <div><a className="brand" href="#top"><Logo />Maval</a><p>Transforming ideas into powerful digital solutions.</p></div>
          <div><h4>Services</h4><ul><li><a href="#services">Web Development</a></li><li><a href="#services">Software Development</a></li><li><a href="#services">Chatbot Development</a></li><li><a href="#services">Mobile App Development</a></li><li><a href="#services">UI/UX Design</a></li></ul></div>
          <div><h4>More</h4><ul><li><a href="#services">Digital Marketing</a></li><li><a href="#services">E-Commerce</a></li><li><a href="#services">Data Analysis</a></li><li><a href="#services">SEO</a></li></ul></div>
          <div><h4>Company</h4><ul><li><a href="#why">About Us</a></li><li><a href="#why">Our Team</a></li><li><a href="#projects">Resources</a></li><li><a href="#projects">Blog</a></li></ul></div>
        </div>
        <div className="big-m" aria-hidden="true">MAVAL</div>
        <div className="legal"><span>© {new Date().getFullYear()} Maval. All rights reserved.</span><div><a href="#top">Terms &amp; Conditions</a><a href="#top">Privacy Policy</a></div></div>
      </div>
    </footer>
  );
}
