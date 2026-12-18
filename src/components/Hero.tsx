import { useEffect, useRef, useState } from 'react';
import { Sky } from '../engine/sky';
import { HeartSolid, Phone, Plane } from './Icons';
import { PHONE, ROTATING_WORDS } from '../data/content';
import { chatBus, reducedMotion } from '../lib/store';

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

  useEffect(() => {
    const s = new Sky(cvRef.current!, heroRef.current!, {
      onHud: setHud,
      onOver: setOver,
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
    fit(ROTATING_WORDS[0]);
    document.fonts?.ready.then(() => fit(ROTATING_WORDS[wi]));
    const iv = setInterval(() => {
      if (document.hidden) return;
      wi = (wi + 1) % ROTATING_WORDS.length;
      const old = rot.firstElementChild as HTMLElement, nw = document.createElement('span');
      nw.textContent = ROTATING_WORDS[wi];
      nw.className = 'in';
      old.classList.add('out');
      fit(ROTATING_WORDS[wi]);
      setTimeout(() => {
        old.remove();
        rot.appendChild(nw);
        requestAnimationFrame(() => requestAnimationFrame(() => (nw.className = '')));
      }, reduce ? 0 : 320);
    }, 2800);
    const onR = () => fit(ROTATING_WORDS[wi]);
    addEventListener('resize', onR);
    return () => {
      clearInterval(iv);
      removeEventListener('resize', onR);
    };
  }, []);

  const start = () => {
    setOver(null);
    sky.current?.start();
    setTip(true);
    setTimeout(() => setTip(false), 3800);
  };
  const leave = () => sky.current?.stop();

  return (
    <section className="hero" id="hero" ref={heroRef}>
      <canvas className="sky" ref={cvRef} tabIndex={-1} aria-label="The Maval seal as a particle galaxy, with a plane. In game mode, move to steer and click to fire at rival planes." />
      <div className="hud-c tr" aria-hidden="true">
        <div>40.7580° N · 73.9855° W</div>
        <div>HDG <b ref={hdgRef}>072°</b> · ALT <b ref={altRef}>3,200</b> FT</div>
        <div>SEAL M · R 265 · GRID 1:1</div>
      </div>
      <div className="copy">
        <div className="wrap">
          <h1>
            We are experts in{' '}
            <span className="l2">
              <span className="rot" ref={rotRef} aria-live="polite"><span>{ROTATING_WORDS[0]}</span></span>
            </span>
          </h1>
          <span className="measure" ref={measRef} aria-hidden="true" />
          <p>At Maval, we transform ideas into innovative digital solutions. From web development to custom applications, we help you take your business to the next level.</p>
          <div className="row">
            <a className="btn acc" href={`tel:${PHONE}`}><Phone />Contact Us</a>
            <a className="btn ghost" href="#services">Our Services</a>
            <button className="btn ink" onClick={start}><Plane />Pilot the plane</button>
          </div>
        </div>
      </div>
      <div className="cue" aria-hidden="true"><i />Scroll</div>
      <div className="ghud">
        <div className="pill"><span className="score">{hud.score.toLocaleString('en-US')}</span><span className="lbl">WAVE {hud.wave}</span></div>
        <div className="pill hearts" aria-label={`${hud.hp} lives left`}>{[0, 1, 2].map((i) => <HeartSolid key={i} full={i < hud.hp} />)}</div>
        <div className="x"><button onClick={leave}>Exit game</button></div>
      </div>
      <div className={`tip${tip ? ' show' : ''}`}>Steer with your pointer · click on a rival to fire · hold to keep firing</div>
      {over && (
        <div className="gover">
          <div className="box">
            <h3>Mission over</h3>
            <div className="big">{over.score.toLocaleString('en-US')}</div>
            <p>{over.isBest ? 'New best score!' : `Best: ${over.best.toLocaleString('en-US')}`}</p>
            <div className="row">
              <button className="btn acc" onClick={start}>Fly again</button>
              <button className="btn ghost" onClick={() => { leave(); chatBus.emit({ type: 'send', text: "I'd like an interactive experience like the plane game on your site. How would that work?" }); }}>Build one like this</button>
              <button className="btn ghost" onClick={leave}>Back to site</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
