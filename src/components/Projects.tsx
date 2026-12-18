import { useEffect, useRef, useState } from 'react';
import { Bubble, Close, Heart, LinkIcon, Logo, Palm, Pin } from './Icons';
import { PersonAvatar } from './Avatar';
import { PROJECTS, type Project } from '../data/content';
import { addComment, fetchComments, type CommentRow } from '../lib/api';
import { store } from '../lib/store';

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' });

/* A stable random seed for "you", so your own avatar stays the same between visits. */
const me = (() => {
  let id = store.get<string | null>('maval-me', null);
  if (!id) { id = Math.random().toString(36).slice(2); store.set('maval-me', id); }
  return id;
})();

function Author({ date }: { date: string }) {
  return (
    <div className="who">
      <span className="av"><Logo /></span>
      <div>
        <b>Maval Tech</b> <span className="dt">· {date}</span>
        <div><span className="mood"><Palm />Feelin' fresh</span></div>
      </div>
    </div>
  );
}

export function Projects() {
  const [liked, setLiked] = useState<Record<string, boolean>>(() => store.get('maval-likes', {}));
  const [open, setOpen] = useState<Project | null>(null);
  const toggleLike = (id: string) => {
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
          <h2>Projects</h2>
          <p>Sites we have designed and built. Like the ones you enjoy and leave a comment: we read every one.</p>
          <div className="count"><b>{String(PROJECTS.length).padStart(2, '0')}</b><span className="lbl">FEATURED</span></div>
        </div>
        <div className="cards">
          {PROJECTS.map((p) => (
            <article className="cheep" key={p.id}>
              <div className="ch-top">
                <div className="pin"><Pin />Pinned Cheep</div>
                <Author date={p.date} />
                <p>{p.description}</p>
              </div>
              <button className="shot" onClick={() => setOpen(p)} aria-label="Open project and comments">
                <img src={p.img} alt="Project screenshot" loading="lazy" decoding="async" width={960} height={720} />
              </button>
              <div className="ch-bot">
                <button className={`act${liked[p.id] ? ' liked' : ''}`} aria-pressed={!!liked[p.id]} aria-label="Like" onClick={() => toggleLike(p.id)}>
                  <Heart /><span>{p.likes + (liked[p.id] ? 1 : 0)}</span>
                </button>
                <button className="act" onClick={() => setOpen(p)} aria-label="Comments"><Bubble /><span>{p.comments}</span></button>
                <a className="visit" href={p.url} target="_blank" rel="noopener noreferrer"><LinkIcon />Visit Project</a>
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

  useEffect(() => {
    const d = ref.current!;
    if (project) {
      if (!d.open) d.showModal();
      setList(null); setText(''); setErr('');
      fetchComments(project.id).then(setList).catch(() => { setList([]); setErr('No se pudieron cargar los comentarios.'); });
    } else if (d.open) d.close();
  }, [project]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = text.trim();
    if (!v || !project || sending) return;
    setSending(true); setErr('');
    try {
      const row = await addComment(project.id, v.slice(0, 1000));
      setList((l) => [row, ...(l ?? [])]);
      setText('');
    } catch {
      setErr('No se pudo publicar el comentario. Inténtalo de nuevo.');
    } finally {
      setSending(false);
    }
  };

  return (
    <dialog ref={ref} aria-label="Project details and comments" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {project && (
        <>
          <div className="md-img">
            <img src={project.img} alt="" />
            <button className="md-x" onClick={onClose} aria-label="Close"><Close /></button>
          </div>
          <div className="md-body">
            <div className="md-head">
              <Author date={project.date} />
              <a className="visit" href={project.url} target="_blank" rel="noopener noreferrer"><LinkIcon />Visit Project</a>
            </div>
            <p>{project.description}</p>
            <form className="cform" onSubmit={submit}>
              <PersonAvatar seed={me} size={44} />
              <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Añade un comentario..." aria-label="Añade un comentario" maxLength={1000} />
              {err && <p className="err" role="alert">{err}</p>}
              <button className="btn acc" disabled={!text.trim() || sending}>{sending ? 'Enviando…' : 'Comentar'}</button>
            </form>
            <div className="clist">
              {list === null ? (
                <p className="empty">Cargando comentarios…</p>
              ) : list.length === 0 ? (
                <p className="empty">Aún no hay comentarios. Sé el primero en comentar.</p>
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
