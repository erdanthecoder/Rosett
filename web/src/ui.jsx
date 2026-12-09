import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { fileUrl, KINDS, listRows, Query } from './lib.js';

export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

/* ---------- router (hash based, works on any static host) ---------- */
export function useRoute() {
  const read = () => (window.location.hash.replace(/^#\/?/, '') || 'home').split('?')[0].split('/');
  const [r, setR] = useState(read);
  useEffect(() => { const f = () => { setR(read()); window.scrollTo({ top: 0 }); }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return r;
}
export const go = (path) => { window.location.hash = `/${path}`; };

/* ---------- icons ---------- */
const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24' };
const paths = {
  home: <><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></>,
  compass: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  chat: <><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z" /></>,
  book: <><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 21V5M19 19v2H6" /></>,
  notes: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></>,
  sigma: <><path d="M18 4H6l6 8-6 8h12" /></>,
  slides: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M12 16v4M8 20h8" /></>,
  quiz: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01" /></>,
  cards: <><rect x="3" y="6" width="14" height="14" rx="2" /><path d="M7 3h12a2 2 0 0 1 2 2v12" /></>,
  check: <><path d="m5 12.5 4.5 4.5L19 7.5" /></>,
  x: <><path d="M6 6l12 12M18 6 6 18" /></>,
  arrowL: <><path d="M15 6l-6 6 6 6" /></>,
  arrowR: <><path d="M9 6l6 6-6 6" /></>,
  upload: <><path d="M12 16V4M6 10l6-6 6 6M4 20h16" /></>,
  download: <><path d="M12 4v12M6 10l6 6 6-6M4 20h16" /></>,
  trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></>,
  edit: <><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" /></>,
  star: <><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" /></>,
  bookmark: <><path d="M6 3h12v18l-6-4-6 4z" /></>,
  shield: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  logout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3" /></>,
  crown: <><path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5z" /></>,
  bolt: <><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  flame: <><path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-5 5-4 9-2-1-3-3-3-3-1 2-2 4-2 6 0 4 3 7 7 7z" /></>,
  eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  inbox: <><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z" /></>,
  pen: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>,
  key: <><circle cx="7.5" cy="15.5" r="4.5" /><path d="m10.7 12.3 9.3-9.3M17 6l3 3M14 9l2 2" /></>,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  sparkle: <><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  refresh: <><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" /></>,
};
export const Icon = ({ n, ...p }) => <svg {...P} {...p}>{paths[n]}</svg>;

export const Logo = ({ size = 34 }) => <img src="./logo.svg" width={size} height={size} alt="" />;
export const Wordmark = () => <span className="brandmark"><Logo size={30} />Rosett</span>;

/* ---------- badges: rubber stamp, sticker, wax seal ---------- */
export const BlueCheck = ({ title = 'Teacher Verified' }) => (
  <svg className="vb" viewBox="0 0 40 40" role="img" aria-label={title}><title>{title}</title>
    <g transform="rotate(-12 20 20)">
      <circle cx="20" cy="20" r="17" fill="none" stroke="#1C3FAA" strokeWidth="3" />
      <circle cx="20" cy="20" r="12.5" fill="none" stroke="#1C3FAA" strokeWidth="1.4" strokeDasharray="2.4 2" />
      <path d="M13 20.5l5 5 9.5-10.5" fill="none" stroke="#1C3FAA" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </g></svg>
);
export const GreenCheck = ({ title = 'Rosett Go+' }) => (
  <svg className="vb" viewBox="0 0 40 40" role="img" aria-label={title}><title>{title}</title>
    <circle cx="20" cy="20" r="18" fill="#2BC48A" stroke="#fff" strokeWidth="2.5" />
    <text x="20" y="25" textAnchor="middle" fontFamily="Caprasimo, Georgia, serif" fontSize="14" fill="#fff">Go+</text></svg>
);
export const OwnerBadge = () => (
  <svg className="seal" viewBox="0 0 48 48" role="img" aria-label="Owner of Rosett"><title>Owner of Rosett</title>
    <defs><radialGradient id="wax" cx="38%" cy="32%" r="70%"><stop offset="0" stopColor="#E2414E" /><stop offset=".55" stopColor="#A8122B" /><stop offset="1" stopColor="#6E0718" /></radialGradient></defs>
    <path d="M24 2c4 0 5 3 8.5 3.6S40 4 42 7.5s-.8 6.3.6 9.6S48 21 46.6 25s-4.4 4-5 7.6 1.4 7-1.8 9.4-6.3-.4-9.8.5S26 46.5 22 46s-4.4-3.6-8-4.6-7 1.4-9.2-1.8.5-6.2-.6-9.6S-.2 25.6 1 21.6s4.6-4 5.6-7.6S5.2 7 8.4 4.8s6.2.6 9.6-.4S20 2 24 2z" fill="url(#wax)" />
    <circle cx="24" cy="24" r="13.5" fill="none" stroke="#5E0514" strokeOpacity=".55" strokeWidth="1.6" />
    <path d="M15 29l-1.6-11 5.8 4.6L24 14l4.8 8.6 5.8-4.6L33 29z" fill="#FFD9C2" fillOpacity=".92" />
    <path d="M15.5 31.5h17" stroke="#FFD9C2" strokeOpacity=".9" strokeWidth="2" strokeLinecap="round" /></svg>
);
export function Badges({ s, big }) {
  if (!s) return null;
  return <span className={`badges ${big ? 'big' : ''}`}>{s.verified && <BlueCheck />}{s.goplus && <GreenCheck />}{s.owner && <OwnerBadge />}</span>;
}

/* Standing (badges) cache so cards can show author badges cheaply */
const standingCache = new Map();
const profileCache = new Map();
export function usePeople(ids) {
  const key = [...new Set(ids.filter(Boolean))].sort().join(',');
  const [, bump] = useState(0);
  useEffect(() => {
    const need = key ? key.split(',').filter((id) => !profileCache.has(id)) : [];
    if (!need.length) return;
    need.forEach((id) => profileCache.set(id, null));
    (async () => {
      for (let i = 0; i < need.length; i += 90) {
        const chunk = need.slice(i, i + 90);
        const [ps, ss] = await Promise.all([
          listRows('profiles', [Query.equal('$id', chunk), Query.limit(100)]).catch(() => []),
          listRows('standing', [Query.equal('$id', chunk), Query.limit(100)]).catch(() => []),
        ]);
        ps.forEach((p) => profileCache.set(p.$id, p)); ss.forEach((s) => standingCache.set(s.$id, s));
      }
      bump((x) => x + 1);
    })();
  }, [key]);
  return { profile: (id) => profileCache.get(id), standing: (id) => standingCache.get(id) };
}
export const forgetPerson = (id) => { profileCache.delete(id); standingCache.delete(id); };

export function Avatar({ p, size = 40 }) {
  const name = p?.name || '?';
  const st = { width: size, height: size, fontSize: size * 0.4 };
  if (p?.avatarId) return <img className="avatar" style={st} src={fileUrl(p.avatarId)} alt={name} />;
  const pal = ['#F7EA48', '#7FE5BE', '#FF8DBF', '#9FD2FF', '#FFB86B'];
  const i = [...(p?.$id || name)].reduce((a, c) => a + c.charCodeAt(0), 0) % pal.length;
  return <span className="avatar" style={{ ...st, background: pal[i], color: '#1B2340' }}>{name.trim().charAt(0).toUpperCase()}</span>;
}

/* ---------- loading: a pencil doodling + a study tip on a sticky note ---------- */
export const TIPS = [
  'Close the book and write down everything you remember. That struggle is what makes it stick.',
  'Ten minutes a day beats three hours the night before. Little and often wins.',
  'Explain it out loud to an imaginary friend. Wherever you get stuck is what to revise.',
  'Mix topics in one session. Switching between them feels harder, and that’s why it works.',
  'Do past papers under a timer. Exams reward speed as much as knowledge.',
  'Sleep is when your brain saves today’s learning. Don’t trade it for one more hour.',
  'Highlighting feels productive but barely helps. Turn the highlight into a question instead.',
  'Draw it. Diagrams, arrows and doodles help you remember more than notes alone.',
  'Study for 25 minutes, then take a 5-minute break. Repeat four times, then rest longer.',
  'Get one wrong? Good. Mistakes you correct stick better than answers you got lucky on.',
  'Put your phone in another room. Even a silent phone on the desk pulls your focus.',
  'Start with the topic you’re avoiding. It gets smaller once you begin.',
  'Write your formulas from memory every morning for a week. They’ll be there in the exam.',
  'Teach a friend. If you can teach it, you know it.',
  'Rewrite your notes shorter each time: a page, then a paragraph, then one line.',
  'Before reading a chapter, guess the answers to its questions. Guessing primes your brain.',
  'Drink water and move a bit between sessions. A tired body makes a slow brain.',
  'Ask “why?” after every fact. Connected facts are much easier to recall.',
  'Revise in different places. Your memory gets less tied to one desk.',
  'Read the mark scheme. Examiners tell you exactly what earns the points.',
  'When you can’t focus, set a 5-minute timer and just start. Momentum does the rest.',
  'Make flashcards in your own words. Copied definitions are easy to forget.',
  'Review yesterday’s work for 5 minutes before starting anything new.',
  'Feeling lost? Go back one step. Most confusion is a gap in something earlier.',
];
export function Loader({ full }) {
  const [i, setI] = useState(() => Math.floor(Math.random() * TIPS.length));
  const [flip, setFlip] = useState(false);
  useEffect(() => {
    const t = setInterval(() => { setFlip(true); setTimeout(() => { setI((x) => (x + 1) % TIPS.length); setFlip(false); }, 320); }, 4200);
    return () => clearInterval(t);
  }, []);
  return (
    <div className={`loader ${full ? 'full' : ''}`} role="status" aria-live="polite">
      <svg className="doodle" viewBox="0 0 220 60" aria-hidden="true">
        <path className="line" d="M6 40 C30 10, 46 52, 70 30 S110 12, 128 36 S170 54, 214 22" />
        <g className="pencil"><path d="M0 0 l26 -8 l6 6 l-26 8z" fill="#F7EA48" stroke="#1B2340" strokeWidth="2" strokeLinejoin="round" /><path d="M0 0 l-7 4 l1 -7z" fill="#1B2340" /><path d="M26 -8 l6 6 l4 -2 l-6 -6z" fill="#FF8DBF" stroke="#1B2340" strokeWidth="2" /></g>
      </svg>
      <div className={`tipnote ${flip ? 'out' : ''}`}><b>Tip #{i + 1}</b>{TIPS[i]}</div>
      <span className="sr">Loading</span>
    </div>
  );
}
export const Spinner = () => <Loader />;

/* ---------- celebrations ---------- */
export function celebrate(x = window.innerWidth / 2, y = window.innerHeight / 3, n = 46) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#F7EA48', '#7FE5BE', '#FF8DBF', '#9FD2FF', '#E0342C', '#1C3FAA'];
  const box = document.createElement('div'); box.className = 'confetti'; document.body.appendChild(box);
  for (let k = 0; k < n; k++) {
    const b = document.createElement('i');
    const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 260;
    b.style.cssText = `left:${x}px;top:${y}px;background:${colors[k % colors.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 120}px;--r:${Math.random() * 720 - 360}deg;animation-delay:${Math.random() * 80}ms;width:${6 + Math.random() * 8}px;height:${8 + Math.random() * 10}px`;
    box.appendChild(b);
  }
  setTimeout(() => box.remove(), 1900);
}
export const Stamp = ({ children, tone = 'red' }) => <div className={`stamp ${tone}`}>{children}</div>;

/* count up a number when it first appears */
export function useCountUp(target, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (typeof target !== 'number' || isNaN(target)) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setV(target); return; }
    let raf, start;
    const step = (t) => { start ??= t; const p = Math.min(1, (t - start) / ms); setV(Math.round(target * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}
export const Empty = ({ icon = 'sparkle', title, children, action }) => (
  <div className="empty"><div className="ico"><Icon n={icon} width="26" height="26" /></div><b>{title}</b><div className="small">{children}</div>{action && <div style={{ marginTop: 16 }}>{action}</div>}</div>
);

export function Modal({ onClose, children, wide }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><div className={`modal ${wide ? 'wide' : ''}`}>{children}</div></div>;
}

export function useAsync(fn, deps) {
  const [state, set] = useState({ loading: true, data: null, error: null });
  const run = useCallback(() => {
    let live = true;
    set((s) => ({ ...s, loading: true }));
    Promise.resolve().then(fn).then((data) => live && set({ loading: false, data, error: null })).catch((error) => live && set({ loading: false, data: null, error }));
    return () => { live = false; };
  }, deps); // eslint-disable-line
  useEffect(run, [run]);
  return { ...state, reload: run };
}

export const kindIcon = { notes: ['notes', '#EEEDFF', '#4338CA'], formulas: ['sigma', '#FFF4DC', '#9A6200'], presentation: ['slides', '#FDECEC', '#B42318'], document: ['notes', '#E6F4FF', '#0B63B6'], quiz: ['quiz', '#E3F8EE', '#08744A'], 'book-unit': ['book', '#F4EBFF', '#6E3FC4'] };

export function ResourceCard({ r, people, status }) {
  const [ic, bg, fg] = kindIcon[r.kind] || kindIcon.notes;
  const p = people?.profile(r.authorId);
  const qs = (r.questions || '').length > 4, cs = (r.cards || '').length > 4;
  return (
    <div className="card rcard" onClick={() => go(`r/${r.$id}`)}>
      <div className="kind">{KINDS[r.kind] || 'Resource'}
        {status && r.status !== 'approved' && <span className={`tag ${r.status === 'rejected' ? 'red' : 'gold'}`} style={{ marginLeft: 'auto' }}>{r.status === 'pending' ? 'In review' : 'Needs changes'}</span>}
      </div>
      <h3>{r.title}</h3>
      {r.summary && <p>{r.summary}</p>}
      <div className="row wrap" style={{ gap: 6 }}>
        <span className="hl small bold" style={{ background: subjectColor(r.subject) }}>{r.subject}</span>{r.level && <span className="small muted">{r.level}</span>}
        {qs && <span className="tag green">has a quiz</span>}{cs && <span className="tag brand">flashcards</span>}
      </div>
      <div className="foot">
        <Avatar p={p} size={24} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p?.name || '…'}</span><Badges s={people?.standing(r.authorId)} />
        <span style={{ marginLeft: 'auto' }} className="stars">{r.ratings ? `${r.rating.toFixed(1)} ★` : <span className="hand" style={{ fontSize: 15 }}>new!</span>}</span>
      </div>
    </div>
  );
}

export function BookCard({ b, people }) {
  const units = (() => { try { return JSON.parse(b.units || '[]'); } catch { return []; } })();
  const p = people?.profile(b.authorId);
  return (
    <div className="card bookcard" onClick={() => go(`b/${b.$id}`)}>
      {b.coverId ? <img className="cover" src={fileUrl(b.coverId)} alt="" /> : <div className="cover">{b.title}</div>}
      <div className="col" style={{ gap: 6, minWidth: 0 }}>
        <span className="tag brand" style={{ width: 'max-content' }}>{b.subject}</span>
        <h3 style={{ fontSize: 16 }}>{b.title}</h3>
        <span className="small muted">{units.length} units{b.level ? ` · ${b.level}` : ''}</span>
        <span className="row small" style={{ gap: 6 }}><Avatar p={p} size={20} />{p?.name}<Badges s={people?.standing(b.authorId)} /></span>
      </div>
    </div>
  );
}

export function StarInput({ value, onChange }) {
  const [h, setH] = useState(0);
  return <span className="row" style={{ gap: 2 }} onMouseLeave={() => setH(0)}>
    {[1, 2, 3, 4, 5].map((i) => <button key={i} type="button" onMouseEnter={() => setH(i)} onClick={() => onChange(i)} style={{ border: 0, background: 'none', cursor: 'pointer', padding: 2, color: (h || value) >= i ? '#F5A524' : '#D8D4CA' }}>
      <Icon n="star" width="26" height="26" fill="currentColor" stroke="none" /></button>)}
  </span>;
}

export const Toggle = ({ on, onClick, disabled }) => <button type="button" className={`switch ${on ? 'on' : ''}`} onClick={onClick} disabled={disabled} aria-pressed={on} />;

const SUBJ = { Mathematics: '#9FD2FF', Physics: '#C7B8FF', Chemistry: '#7FE5BE', Biology: '#B6F09C', English: '#FF8DBF', History: '#FFC98B', Geography: '#9CE7E1', 'Computer Science': '#F7EA48', Economics: '#FFB4A8', Business: '#E6C9A8', Languages: '#FFA8D9', Arts: '#FFD86B', Other: '#DDE3EE' };
export const subjectColor = (s) => `linear-gradient(100deg,transparent 2%,${SUBJ[s] || SUBJ.Other} 5%,${SUBJ[s] || SUBJ.Other} 95%,transparent 98%)`;
export const subjectFlat = (s) => SUBJ[s] || SUBJ.Other;
const SPINE = ['#1C3FAA', '#C23B2E', '#0B7A52', '#6B3FA0', '#D98B19', '#22306B', '#B5376D'];
export function Spine({ b }) {
  const units = (() => { try { return JSON.parse(b.units || '[]'); } catch { return []; } })();
  const i = [...b.$id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return <button className="spine" title={b.title} style={{ '--sc': SPINE[i % SPINE.length], '--h': `${190 + (i % 5) * 14}px` }} onClick={() => go(`b/${b.$id}`)}>
    <span>{b.title.length > 34 ? b.title.slice(0, 32) + '…' : b.title}</span><small>{units.length} units</small></button>;
}
