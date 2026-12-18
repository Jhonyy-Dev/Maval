import { useEffect, useRef } from 'react';
import { Arrow, Check, Logo, Moon, Phone, Plane, Spark, Sun } from './Icons';
import { PersonAvatar } from './Avatar';
import { ManhattanMap } from './ManhattanMap';
import { BOARD_ROWS, PHONE, PHONE_LABEL, REASONS, SERVICES, TESTIMONIALS, TICKER } from '../data/content';
import { chatBus, reducedMotion } from '../lib/store';
import { setLang, useLang, useT } from '../lib/i18n';
import { act } from '../lib/track';

const book = (where: string) => { act('click', `Reservar llamada (${where})`); chatBus.emit({ type: 'book' }); };
const callUs = () => act('click', 'Tocó el teléfono para llamar');

export function Nav({ dark, onToggle }: { dark: boolean; onToggle: (e: React.MouseEvent) => void }) {
  const ref = useRef<HTMLElement>(null);
  const lang = useLang();
  const t = useT();
  useEffect(() => {
    let solid = false;
    const on = () => { const s = scrollY > 40; if (s !== solid) { solid = s; ref.current?.classList.toggle('solid', s); } };
    addEventListener('scroll', on, { passive: true });
    on();
    return () => removeEventListener('scroll', on);
  }, []);
  const switchLang = () => {
    const next = lang === 'en' ? 'es' : 'en';
    act('lang', next === 'es' ? 'Cambió el idioma a español' : 'Cambió el idioma a inglés');
    setLang(next);
  };
  return (
    <header className="nav" ref={ref}>
      <div className="wrap">
        <a className="brand" href="#top" aria-label={t('Maval home', 'Inicio de Maval')}><Logo />Maval</a>
        <ul>
          <li><a href="#projects">{t('Projects', 'Proyectos')}</a></li>
          <li><a href="#why">{t('Why us', 'Por qué nosotros')}</a></li>
          <li><a href="#services">{t('Services', 'Servicios')}</a></li>
          <li><a href="#contact">{t('Contact', 'Contacto')}</a></li>
        </ul>
        <button className="lng" onClick={switchLang} aria-label={t('Ver la web en español', 'View the site in English')} title={t('Español', 'English')}>
          <span className={lang === 'en' ? 'on' : ''}>EN</span><span className={lang === 'es' ? 'on' : ''}>ES</span>
        </button>
        <button className="tgl" onClick={(e) => { act('theme', dark ? 'Cambió a tema claro' : 'Cambió a tema oscuro'); onToggle(e); }}
          aria-label={dark ? t('Switch to light theme', 'Cambiar a tema claro') : t('Switch to dark theme', 'Cambiar a tema oscuro')}>
          {dark ? <Sun /> : <Moon />}
        </button>
        <button className="btn acc" onClick={() => book('menú')}><span className="cta-l">{t('Book a call', 'Agenda una llamada')}</span><span className="cta-s">{t('Book', 'Agendar')}</span></button>
      </div>
    </header>
  );
}

export function Ticker() {
  const lang = useLang();
  const items = [...TICKER, ...TICKER];
  return (
    <div className="tick" aria-hidden="true">
      <div className="tr">
        {items.map((it, i) => (
          <span key={i}>{it.outline ? <em>{it.t[lang]}</em> : it.t[lang]}<Spark /></span>
        ))}
      </div>
    </div>
  );
}

const CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+';
const Cells = ({ s }: { s: string }) => (
  <>{[...s].map((c, i) => <i key={i} data-c={c}>{c === ' ' ? ' ' : c}</i>)}</>
);

export function Board() {
  const ref = useRef<HTMLDivElement>(null);
  const lang = useLang();
  const t = useT();
  const shown = useRef(false);
  useEffect(() => {
    const el = ref.current!;
    let raf = 0;
    /* Split-flap animation: one frame loop flips every cell until it lands on its letter. */
    const flip = () => {
      if (reducedMotion()) return;
      const cells = [...el.querySelectorAll<HTMLElement>('.flap i')].filter((c) => c.dataset.c !== ' ');
      const left = cells.map((_, k) => 6 + Math.floor(Math.random() * 12) + (k % 8));
      let last = 0;
      const step = (ts: number) => {
        if (ts - last >= 55) {
          last = ts;
          let busy = false;
          cells.forEach((c, k) => {
            if (left[k] <= 0) return;
            busy = true;
            c.textContent = --left[k] <= 0 ? c.dataset.c ?? '' : CH[Math.floor(Math.random() * CH.length)];
          });
          if (!busy) return;
        }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    if (shown.current) { flip(); return () => cancelAnimationFrame(raf); }
    const io = new IntersectionObserver((es) => {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      shown.current = true;
      flip();
    }, { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [lang]);
  return (
    <section className="board-s" id="numbers" aria-labelledby="bh">
      <div className="wrap">
        <div className="board" ref={ref}>
          <div className="board-h"><h2 id="bh">{t('Maval in numbers', 'Maval en números')}</h2><span className="lbl">{t('UPDATED 2026', 'ACTUALIZADO 2026')}</span></div>
          <div className="brow hd" aria-hidden="true"><span className="code">{t('CODE', 'CÓDIGO')}</span><span>{t('METRIC', 'MÉTRICA')}</span><span>{t('COUNT', 'TOTAL')}</span><span className="stc">{t('STATUS', 'ESTADO')}</span></div>
          {BOARD_ROWS[lang].map((r) => (
            <div className="brow" key={lang + r[0]}>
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
  const lang = useLang();
  const t = useT();
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -30% 0px' });
    ref.current!.querySelectorAll('li:not(.on)').forEach((li) => io.observe(li));
    return () => io.disconnect();
  }, [lang]);
  return (
    <section id="why">
      <div className="wrap ck">
        <div className="side">
          <h2>{t('Why work with us?', '¿Por qué trabajar con nosotros?')}</h2>
          <p>{t('We combine expertise, innovation, and dedication to deliver exceptional results for every project.', 'Combinamos experiencia, innovación y dedicación para entregar resultados excepcionales en cada proyecto.')}</p>
          <button className="btn acc" onClick={() => book('por qué nosotros')}>{t('Book a free consultation', 'Agenda una consulta gratis')}</button>
        </div>
        <ul className="items" ref={ref}>
          {REASONS[lang].map(([h, d], i) => (
            <li key={i}>
              <span className="cbox"><Check /></span>
              <div>
                <div className="it-h"><h3>{h}</h3><span className="dots" /><span className="st">{t('CHECKED', 'VERIFICADO')}</span></div>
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
  const lang = useLang();
  const t = useT();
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
    act('services', 'Recorrió las tarjetas de servicios', true);
    const p = passes.current!, card = p.querySelector<HTMLElement>('.pass');
    if (card) p.scrollBy({ left: d * (card.offsetWidth + 22), behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  return (
    <section className="svc" id="services">
      <div className="wrap svc-h" ref={head}>
        <div><h2>{t('Our Services', 'Nuestros Servicios')}</h2><p>{t('Digital solutions for your business. Pick a destination and we fly you there.', 'Soluciones digitales para tu negocio. Elige un destino y te llevamos volando.')}</p></div>
        <div className="arrows">
          <button onClick={() => step(-1)} aria-label={t('Previous service', 'Servicio anterior')}><Arrow className="flip" /></button>
          <button onClick={() => step(1)} aria-label={t('Next service', 'Servicio siguiente')}><Arrow /></button>
        </div>
      </div>
      <div className="passes" ref={passes} tabIndex={0} aria-label={t('Services, scroll sideways', 'Servicios, desliza hacia los lados')}
        onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); step(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); } }}>
        {SERVICES.map((s, i) => (
          <article className="pass" key={s.code}>
            <div className="pmain">
              <div className="route">
                <div><span className="lbl">{t('FROM', 'DESDE')}</span><b>{t('IDEA', 'IDEA')}</b></div>
                <span className="path"><Plane /></span>
                <div><span className="lbl">{t('TO', 'HACIA')}</span><b>{s.code}</b></div>
              </div>
              <h3>{s.title[lang]}</h3>
              <p>{s.description[lang]}</p>
              <div className="meta">{s.meta.map(([k, v]) => <div key={k.en}><span className="lbl">{k[lang].toUpperCase()}</span>{v[lang]}</div>)}</div>
            </div>
            <div className="stub">
              <span className="lbl">{t('GATE', 'PUERTA')} {String(i + 1).padStart(2, '0')}</span>
              <span className="code">{s.code}</span>
              <span className="bars" />
              <button onClick={() => {
                act('click', `Preguntó por el servicio: ${s.title.es}`);
                chatBus.emit({ type: 'send', text: t(`Tell me more about your ${s.title.en.toLowerCase()} service.`, `Cuéntame más sobre su servicio de ${s.title.es.toLowerCase()}.`) });
              }}>{t('Ask about it', 'Preguntar')}</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Testimonials() {
  const lang = useLang();
  const t = useT();
  const Row = ({ hidden }: { hidden?: boolean }) => (
    <>
      {TESTIMONIALS.map((q) => (
        <figure className="q" key={q.name + (hidden ? '-h' : '')} aria-hidden={hidden || undefined}>
          <blockquote>{q.quote[lang]}</blockquote>
          <figcaption>
            <PersonAvatar seed={q.name} gender={q.gender} size={46} />
            <div><b>{q.name}</b><span className="role">{q.role[lang]}</span></div>
          </figcaption>
        </figure>
      ))}
    </>
  );
  return (
    <section id="clients">
      <div className="wrap tst-h"><h2>{t('What our clients say', 'Lo que dicen nuestros clientes')}</h2><p>{t('Businesses and entrepreneurs trust us.', 'Empresas y emprendedores confían en nosotros.')}</p></div>
      <div className="marq" tabIndex={0} aria-label={t('Client testimonials, hover or focus to pause', 'Testimonios de clientes; pasa el cursor para pausar')}>
        <div className="mt"><Row /><Row hidden /></div>
      </div>
    </section>
  );
}

export function Contact() {
  const t = useT();
  return (
    <section id="contact" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <div className="cta">
          <div>
            <h2>{t('Ready for take-off?', '¿Listo para despegar?')}</h2>
            <p>{t('Tell us what you want to build. The first 30-minute call is free, and you leave with a clear flight plan.', 'Cuéntanos qué quieres construir. La primera llamada de 30 minutos es gratis y sales con un plan de vuelo claro.')}</p>
            <div className="row">
              <button className="btn acc" onClick={() => book('contacto')}>{t('Book a free call', 'Agenda una llamada gratis')}</button>
              <a className="btn ghost" href={`tel:${PHONE}`} onClick={callUs}><Phone />{PHONE_LABEL}</a>
            </div>
            <div className="addr">
              <div><span className="lbl">{t('BASED IN', 'UBICADOS EN')}</span>Manhattan, New York</div>
              <div><span className="lbl">{t('WORKING', 'TRABAJAMOS')}</span>{t('With clients worldwide', 'Con clientes de todo el mundo')}</div>
            </div>
          </div>
          <ManhattanMap />
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  const t = useT();
  return (
    <footer>
      <div className="wrap">
        <div className="foot">
          <div><a className="brand" href="#top"><Logo />Maval</a><p>{t('Transforming ideas into powerful digital solutions.', 'Transformamos ideas en soluciones digitales poderosas.')}</p></div>
          <nav aria-label={t('Services', 'Servicios')}><h4>{t('Services', 'Servicios')}</h4><ul>
            <li><a href="#services">{t('Web Development', 'Desarrollo Web')}</a></li><li><a href="#services">{t('Software Development', 'Desarrollo de Software')}</a></li>
            <li><a href="#services">{t('Chatbot Development', 'Desarrollo de Chatbots')}</a></li><li><a href="#services">{t('Mobile App Development', 'Desarrollo de Apps Móviles')}</a></li>
            <li><a href="#services">{t('UI/UX Design', 'Diseño UI/UX')}</a></li></ul></nav>
          <nav aria-label={t('More', 'Más')}><h4>{t('More', 'Más')}</h4><ul>
            <li><a href="#services">{t('Digital Marketing', 'Marketing Digital')}</a></li><li><a href="#services">E-Commerce</a></li>
            <li><a href="#services">{t('Data Analysis', 'Análisis de Datos')}</a></li><li><a href="#services">SEO</a></li></ul></nav>
          <nav aria-label={t('Company', 'Empresa')}><h4>{t('Company', 'Empresa')}</h4><ul>
            <li><a href="#why">{t('About Us', 'Nosotros')}</a></li><li><a href="#why">{t('Our Team', 'Nuestro Equipo')}</a></li>
            <li><a href="#projects">{t('Resources', 'Recursos')}</a></li><li><a href="#projects">Blog</a></li></ul></nav>
        </div>
        <div className="big-m" aria-hidden="true">MAVAL</div>
        <div className="legal"><span>© {new Date().getFullYear()} Maval. {t('All rights reserved.', 'Todos los derechos reservados.')}</span><div><a href="#top">{t('Terms & Conditions', 'Términos y Condiciones')}</a><a href="#top">{t('Privacy Policy', 'Política de Privacidad')}</a></div></div>
      </div>
    </footer>
  );
}
