import { useEffect, useRef, useState } from 'react';
import { Sky } from '../engine/sky';
import { HeartSolid, Phone, Plane } from './Icons';
import { PHONE, ROTATING_WORDS } from '../data/content';
import { chatBus, reducedMotion } from '../lib/store';
import { useLang, useT } from '../lib/i18n';
import { act } from '../lib/track';

export function Hero({ dark }: { dark: boolean }) {
  const heroRef = useRef<HTMLElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const hdgRef = useRef<HTMLElement>(null);
  const altRef = useRef<HTMLElement>(null);
  const rotRef = useRef<HTMLSpanElement>(null);
  const measRef = useRef<HTMLSpanElement>(null);
  const sky = useRef<Sky | null>(null);
  const [hud, setHud] = useState({ score: 0, wave: 1, hp: 3 });
  const [over, setOver] = useState<{ score: number; best: number; isBest: boolean } | null>(null);
  const [tip, setTip] = useState(false);
  const lang = useLang();
  const t = useT();
  const words = ROTATING_WORDS[lang];

  useEffect(() => {
    const s = new Sky(cvRef.current!, heroRef.current!, {
      onHud: setHud,
      onOver: (r) => { setOver(r); act('game', `Jugó al avión: ${r.score.toLocaleString('es-ES')} puntos`); },
      onMode: (p) => {
        document.body.classList.toggle('game-on', p);
        if (!p) setOver(null);
      },
    }, { hdg: hdgRef.current, alt: altRef.current });
    sky.current = s;
    return () => {
      s.destroy();
      document.body.classList.remove('game-on');
    };
  }, []);

  useEffect(() => {
    sky.current?.setDark(dark);
  }, [dark]);

  /* rotating word in the amber pill */
  useEffect(() => {
    const rot = rotRef.current!, meas = measRef.current!;
    const reduce = reducedMotion();
    let wi = 0;
    const fit = (w: string) => {
      meas.style.fontSize = getComputedStyle(rot).fontSize;
      meas.textContent = w;
      rot.style.width = meas.offsetWidth + parseFloat(getComputedStyle(rot).paddingLeft) * 2 + 2 + 'px';
    };
    rot.innerHTML = '';
    const first = document.createElement('span'); first.textContent = words[0]; rot.appendChild(first);
    fit(words[0]);
    document.fonts?.ready.then(() => fit(words[wi]));
    const iv = setInterval(() => {
      if (document.hidden) return;
      wi = (wi + 1) % words.length;
      const old = rot.firstElementChild as HTMLElement, nw = document.createElement('span');
      nw.textContent = words[wi];
      nw.className = 'in';
      old.classList.add('out');
      fit(words[wi]);
      setTimeout(() => {
        old.remove();
        rot.appendChild(nw);
        requestAnimationFrame(() => requestAnimationFrame(() => (nw.className = '')));
      }, reduce ? 0 : 320);
    }, 2800);
    const onR = () => fit(words[wi]);
    addEventListener('resize', onR);
    return () => {
      clearInterval(iv);
      removeEventListener('resize', onR);
    };
  }, [words]);

  const start = () => {
    act('game', 'Empezó a jugar al avión', true);
    setOver(null);
    sky.current?.start();
    setTip(true);
    setTimeout(() => setTip(false), 3800);
  };
  const leave = () => sky.current?.stop();

  return (
    <section className="hero" id="hero" ref={heroRef}>
      <canvas className="sky" ref={cvRef} tabIndex={-1} aria-label={t('The Maval seal as a particle galaxy, with a plane. In game mode, move to steer and click to fire at rival planes.', 'El sello de Maval como una galaxia de partículas, con un avión. En modo juego, mueve para dirigir y haz clic para disparar a los aviones rivales.')} />
      <div className="hud-c tr" aria-hidden="true">
        <div>40.7580° N · 73.9855° W</div>
        <div>HDG <b ref={hdgRef}>072°</b> · ALT <b ref={altRef}>3,200</b> FT</div>
        <div>SEAL M · R 265 · GRID 1:1</div>
      </div>
      <div className="copy">
        <div className="wrap">
          <h1>
            {t('We are experts in', 'Somos expertos en')}{' '}
            <span className="l2">
              <span className="rot" ref={rotRef} aria-live="polite" />
            </span>
          </h1>
          <span className="measure" ref={measRef} aria-hidden="true" />
          <p>{t('At Maval, we transform ideas into innovative digital solutions. From web development to custom applications, we help you take your business to the next level.', 'En Maval transformamos ideas en soluciones digitales innovadoras. Desde desarrollo web hasta aplicaciones a medida, te ayudamos a llevar tu negocio al siguiente nivel.')}</p>
          <div className="row">
            <a className="btn acc" href={`tel:${PHONE}`} onClick={() => act('click', 'Tocó el teléfono para llamar')}><Phone />{t('Contact Us', 'Contáctanos')}</a>
            <a className="btn ghost" href="#services">{t('Our Services', 'Nuestros Servicios')}</a>
            <button className="btn ink" onClick={start}><Plane />{t('Pilot the plane', 'Pilotea el avión')}</button>
          </div>
        </div>
      </div>
      <div className="cue" aria-hidden="true"><i />{t('Scroll', 'Desliza')}</div>
      <div className="ghud">
        <div className="pill"><span className="score">{hud.score.toLocaleString('en-US')}</span><span className="lbl">{t('WAVE', 'OLEADA')} {hud.wave}</span></div>
        <div className="pill hearts" aria-label={t(`${hud.hp} lives left`, `${hud.hp} vidas restantes`)}>{[0, 1, 2].map((i) => <HeartSolid key={i} full={i < hud.hp} />)}</div>
        <div className="x"><button onClick={leave}>{t('Exit game', 'Salir del juego')}</button></div>
      </div>
      <div className={`tip${tip ? ' show' : ''}`}>{t('Steer with your pointer · click on a rival to fire · hold to keep firing', 'Dirige con el puntero · haz clic en un rival para disparar · mantén presionado para seguir disparando')}</div>
      {over && (
        <div className="gover">
          <div className="box">
            <h3>{t('Mission over', 'Misión terminada')}</h3>
            <div className="big">{over.score.toLocaleString('en-US')}</div>
            <p>{over.isBest ? t('New best score!', '¡Nuevo récord!') : `${t('Best', 'Récord')}: ${over.best.toLocaleString('en-US')}`}</p>
            <div className="row">
              <button className="btn acc" onClick={start}>{t('Fly again', 'Volar otra vez')}</button>
              <button className="btn ghost" onClick={() => { leave(); act('click', 'Quiere un juego como el del avión'); chatBus.emit({ type: 'send', text: t("I'd like an interactive experience like the plane game on your site. How would that work?", 'Me gustaría una experiencia interactiva como el juego del avión de su web. ¿Cómo funcionaría?') }); }}>{t('Build one like this', 'Quiero uno así')}</button>
              <button className="btn ghost" onClick={leave}>{t('Back to site', 'Volver a la web')}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
