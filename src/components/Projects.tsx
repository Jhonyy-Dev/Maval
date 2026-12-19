import { useEffect, useRef, useState } from 'react';
import { Bubble, Close, Heart, LinkIcon, Logo, Palm, Pin } from './Icons';
import { PersonAvatar } from './Avatar';
import { PROJECTS, type Project } from '../data/content';
import { addComment, fetchComments, type CommentRow } from '../lib/api';
import { store } from '../lib/store';
import { getLang, useLang, useT } from '../lib/i18n';
import { act } from '../lib/track';

const fmt = (iso: string) =>
  new Date(iso).toLocaleString(getLang() === 'es' ? 'es-ES' : 'en-US', { day: 'numeric', month: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' });

/* A stable random seed for "you", so your own avatar stays the same between visits. */
const me = (() => {
  let id = store.get<string | null>('maval-me', null);
  if (!id) { id = Math.random().toString(36).slice(2); store.set('maval-me', id); }
  return id;
})();

function Author({ date }: { date: string }) {
  const t = useT();
  return (
    <div className="who">
      <span className="av"><Logo /></span>
      <div>
        <b>Maval Tech</b> <span className="dt">· {date}</span>
        <div><span className="mood"><Palm />{t("Feelin' fresh", 'Con buena vibra')}</span></div>
      </div>
    </div>
  );
}

export function Projects() {
  const [liked, setLiked] = useState<Record<string, boolean>>(() => store.get('maval-likes', {}));
  const [open, setOpen] = useState<Project | null>(null);
  const lang = useLang();
  const t = useT();
  const show = (p: Project) => { act('project', `Abrió el proyecto ${p.id}`); setOpen(p); };
  const toggleLike = (id: string) => {
    if (!liked[id]) act('like', `Le dio me gusta a ${id}`);
    setLiked((l) => {
      const n = { ...l, [id]: !l[id] };
      store.set('maval-likes', n);
      return n;
    });
  };
  return (
    <section id="projects">
      <div className="wrap pj">
        <div className="side">
          <h2>{t('Projects', 'Proyectos')}</h2>
          <p>{t('Sites we have designed and built. Like the ones you enjoy and leave a comment: we read every one.', 'Sitios que hemos diseñado y construido. Dale me gusta a los que te gusten y deja un comentario: leemos todos.')}</p>
          <div className="count"><b>{String(PROJECTS.length).padStart(2, '0')}</b><span className="lbl">{t('FEATURED', 'DESTACADOS')}</span></div>
        </div>
        <div className="cards">
          {PROJECTS.map((p) => (
            <article className="cheep" key={p.id}>
              <div className="ch-top">
                <div className="pin"><Pin />{t('Pinned Cheep', 'Cheep fijado')}</div>
                <Author date={p.date} />
                <p>{p.description[lang]}</p>
              </div>
              <button className="shot" onClick={() => show(p)} aria-label={t('Open project and comments', 'Abrir proyecto y comentarios')}>
                <img src={p.img} alt={t(`Screenshot of the ${p.id} project by Maval`, `Captura del proyecto ${p.id} de Maval`)} loading="lazy" decoding="async" width={960} height={720} />
              </button>
              <div className="ch-bot">
                <button className={`act${liked[p.id] ? ' liked' : ''}`} aria-pressed={!!liked[p.id]} aria-label={t('Like', 'Me gusta')} onClick={() => toggleLike(p.id)}>
                  <Heart /><span>{p.likes + (liked[p.id] ? 1 : 0)}</span>
                </button>
                <button className="act" onClick={() => show(p)} aria-label={t('Comments', 'Comentarios')}><Bubble /><span>{p.comments}</span></button>
                <a className="visit" href={p.url} target="_blank" rel="noopener noreferrer" onClick={() => act('visit', `Visitó el sitio del proyecto ${p.id}`)}><LinkIcon />{t('Visit Project', 'Ver proyecto')}</a>
              </div>
            </article>
          ))}
        </div>
      </div>
      <ProjectModal project={open} onClose={() => setOpen(null)} />
    </section>
  );
}

function ProjectModal({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [list, setList] = useState<CommentRow[] | null>(null);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [sending, setSending] = useState(false);
  const lang = useLang();
  const t = useT();

  useEffect(() => {
    const d = ref.current!;
    if (project) {
      if (!d.open) d.showModal();
      setList(null); setText(''); setErr('');
      fetchComments(project.id).then(setList).catch(() => { setList([]); setErr(t('Comments could not be loaded.', 'No se pudieron cargar los comentarios.')); });
    } else if (d.open) d.close();
  }, [project]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = text.trim();
    if (!v || !project || sending) return;
    setSending(true); setErr('');
    try {
      const row = await addComment(project.id, v.slice(0, 500));
      setList((l) => [row, ...(l ?? [])]);
      act('comment', `Comentó en ${project.id}: "${v.slice(0, 120)}"`);
      setText('');
    } catch (e) {
      const why = (e as Error).message;
      setErr(why === 'blocked' || why === 'links' ? t('Not posted: links, code and many comments in a row are not allowed.', 'No se publicó: no se permiten enlaces, código ni muchos comentarios seguidos.')
        : t('The comment could not be posted. Please try again.', 'No se pudo publicar el comentario. Inténtalo de nuevo.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <dialog ref={ref} aria-label={t('Project details and comments', 'Detalles del proyecto y comentarios')} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {project && (
        <>
          <div className="md-img">
            <img src={project.img} alt="" />
            <button className="md-x" onClick={onClose} aria-label={t('Close', 'Cerrar')}><Close /></button>
          </div>
          <div className="md-body">
            <div className="md-head">
              <Author date={project.date} />
              <a className="visit" href={project.url} target="_blank" rel="noopener noreferrer" onClick={() => act('visit', `Visitó el sitio del proyecto ${project.id}`)}><LinkIcon />{t('Visit Project', 'Ver proyecto')}</a>
            </div>
            <p>{project.description[lang]}</p>
            <form className="cform" onSubmit={submit}>
              <PersonAvatar seed={me} size={44} />
              <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Add a comment...', 'Añade un comentario...')} aria-label={t('Add a comment', 'Añade un comentario')} maxLength={500} />
              {err && <p className="err" role="alert">{err}</p>}
              <button className="btn acc" disabled={!text.trim() || sending}>{sending ? t('Sending…', 'Enviando…') : t('Comment', 'Comentar')}</button>
            </form>
            <div className="clist">
              {list === null ? (
                <p className="empty">{t('Loading comments…', 'Cargando comentarios…')}</p>
              ) : list.length === 0 ? (
                <p className="empty">{t('No comments yet. Be the first to comment.', 'Aún no hay comentarios. Sé el primero en comentar.')}</p>
              ) : (
                list.map((c) => (
                  <div className="cm" key={c.id}>
                    <PersonAvatar seed={`c${c.id}`} size={40} />
                    <div className="bub">
                      <b>{c.user_name}</b><time dateTime={c.created_at}>{fmt(c.created_at)}</time>
                      <p>{c.content}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}
