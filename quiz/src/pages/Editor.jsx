import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Settings2, ListChecks, ToggleLeft, Keyboard, ArrowUp, ArrowDown, Copy, Trash2, Plus, X, Lock, Globe, Play, Save } from 'lucide-react';
import { supabase, go, THEMES, THEME_NAMES, QUIZ_ICONS, nice } from '../lib.js';
import { useApp, TopBar, Spinner, Shape, tileStyle, Glyph, QuizIcon } from '../ui.jsx';

const TIMES = [5, 10, 20, 30, 45, 60, 90, 120];
const TYPES = { mcq: 'Multiple choice', tf: 'True or false', type: 'Type answer' };
const blankQ = (type = 'mcq') => ({
  type, q: '', time: type === 'type' ? 30 : 20, points: 'standard',
  options: type === 'tf' ? ['True', 'False'] : ['', '', '', ''], correct: type === 'tf' ? [0] : [], accept: [''],
});
const fromDb = (q) => ({ ...blankQ(q.type), ...q, options: q.type === 'mcq' ? [...q.options, '', '', '', ''].slice(0, 4) : q.options || ['True', 'False'], accept: q.accept?.length ? q.accept : [''] });

function problems(q) {
  if (!q.q.trim()) return 'Write the question';
  if (q.type === 'mcq') {
    const filled = q.options.map((o) => o.trim()).filter(Boolean);
    if (filled.length < 2) return 'Fill in at least 2 answers';
    if (!q.correct.some((c) => q.options[c]?.trim())) return 'Mark a correct answer';
  }
  if (q.type === 'type' && !q.accept.some((a) => a.trim())) return 'Add an accepted answer';
  return null;
}
function toDb(q) {
  const out = { type: q.type, q: q.q.trim(), time: q.time, points: q.points };
  if (q.type === 'mcq') {
    // drop empty options and remap the correct indexes
    const keep = q.options.map((o, i) => [o.trim(), i]).filter(([o]) => o);
    out.options = keep.map(([o]) => o);
    out.correct = keep.map(([, i], k) => (q.correct.includes(i) ? k : -1)).filter((k) => k >= 0);
  } else if (q.type === 'tf') out.correct = [q.correct[0] === 1 ? 1 : 0];
  else out.accept = q.accept.map((a) => a.trim()).filter(Boolean);
  return out;
}

export default function Editor({ id }) {
  const { notify } = useApp();
  const [z, setZ] = useState(null);
  const [sel, setSel] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showSettings, setShowSettings] = useState(!id);
  const qref = useRef();

  useEffect(() => {
    if (!id) { setZ({ title: '', description: '', theme: 'grape', emoji: 'bolt', visibility: 'private', questions: [blankQ()] }); return; }
    supabase.from('quizzes').select('*').eq('id', id).maybeSingle().then(({ data, error }) => {
      if (error || !data) { notify('Quiz not found', true); go('library'); return; }
      setZ({ ...data, questions: data.questions.length ? data.questions.map(fromDb) : [blankQ()] });
    });
  }, [id]); // eslint-disable-line
  useEffect(() => {
    const k = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save(); } };
    const leave = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('keydown', k); window.addEventListener('beforeunload', leave);
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('beforeunload', leave); };
  });
  if (!z) return <div className="screen center"><Spinner /></div>;

  const qs = z.questions; const q = qs[Math.min(sel, qs.length - 1)];
  const patch = (p) => { setZ({ ...z, ...p }); setDirty(true); };
  const setQ = (p) => patch({ questions: qs.map((x, i) => (i === sel ? { ...x, ...p } : x)) });
  const add = (type) => { const n = [...qs, blankQ(type)]; patch({ questions: n }); setSel(n.length - 1); setTimeout(() => qref.current?.focus(), 30); };
  const move = (d) => { const j = sel + d; if (j < 0 || j >= qs.length) return; const n = qs.slice(); [n[sel], n[j]] = [n[j], n[sel]]; patch({ questions: n }); setSel(j); };
  const dup = () => { const n = qs.slice(); n.splice(sel + 1, 0, JSON.parse(JSON.stringify(q))); patch({ questions: n }); setSel(sel + 1); };
  const del = () => { if (qs.length === 1) { patch({ questions: [blankQ()] }); return; } const n = qs.filter((_, i) => i !== sel); patch({ questions: n }); setSel(Math.max(0, sel - 1)); };
  const switchType = (type) => setQ({ ...blankQ(type), q: q.q, time: q.time, points: q.points });

  async function save(andHost) {
    if (busy) return;
    if (!z.title.trim()) { setShowSettings(true); notify('Give your quiz a title', true); return; }
    const bad = qs.findIndex(problems);
    if (bad >= 0) { setSel(bad); notify(`Question ${bad + 1}: ${problems(qs[bad])}`, true); return; }
    setBusy(true);
    const row = { title: z.title.trim(), description: z.description.trim(), theme: z.theme, emoji: z.emoji, visibility: z.visibility, questions: qs.map(toDb) };
    const res = id ? await supabase.from('quizzes').update(row).eq('id', id).select('id').single() : await supabase.from('quizzes').insert(row).select('id').single();
    setBusy(false);
    if (res.error) { notify(nice(res.error), true); return; }
    setDirty(false); notify('Saved');
    if (andHost) go(`host/${res.data.id}`); else if (!id) go(`edit/${res.data.id}`);
  }
  const [g1, g2] = THEMES[z.theme] || THEMES.grape;

  return (
    <div className="page editor">
      <TopBar />
      <div className="ed-bar">
        <button className="btn ghost sm" onClick={() => (!dirty || confirm('Leave without saving?')) && go('library')}><ArrowLeft size={16} />Back</button>
        <button className="ed-title" onClick={() => setShowSettings(true)}><span className="ed-emoji" style={{ background: g1 }}><QuizIcon k={z.emoji} size={18} /></span>{z.title || 'Untitled quiz'}<Settings2 size={16} className="dim" /></button>
        <span className="grow" />
        <span className="small muted">{dirty ? 'Unsaved changes' : 'All saved'}</span>
        <button className="btn" disabled={busy} onClick={() => save(false)}><Save size={16} />{busy ? 'Saving…' : 'Save'}</button>
        <button className="btn primary" disabled={busy} onClick={() => save(true)}><Play size={16} fill="currentColor" />Save and host</button>
      </div>

      <div className="ed-grid">
        <aside className="ed-list">
          {qs.map((x, i) => (
            <button key={i} className={`ed-thumb ${i === sel ? 'on' : ''} ${problems(x) ? 'warn' : ''}`} onClick={() => setSel(i)}>
              <span className="n">{i + 1}</span><span className="t">{x.q || <i>New question</i>}</span><small>{TYPES[x.type]} · {x.time}s{x.points === 'double' ? ' · 2×' : ''}</small>
            </button>))}
          <div className="ed-add">
            <b className="small">Add question</b>
            <button className="btn sm block" onClick={() => add('mcq')}><ListChecks size={16} />Multiple choice</button>
            <button className="btn sm block" onClick={() => add('tf')}><ToggleLeft size={16} />True or false</button>
            <button className="btn sm block" onClick={() => add('type')}><Keyboard size={16} />Type answer</button>
          </div>
        </aside>

        <main className="ed-main" style={{ '--g1': g1, '--g2': g2 }}>
          <div className="ed-stage">
            <textarea ref={qref} className="ed-q" maxLength={300} placeholder="Start typing your question…" value={q.q} onChange={(e) => setQ({ q: e.target.value })} />
            <div className="ed-count">{q.q.length}/300</div>
            {q.type === 'mcq' && <div className="tiles edit">{q.options.map((o, k) => (
              <div key={k} className={`tile ${q.correct.includes(k) ? 'correct' : ''}`} style={tileStyle(k)}>
                <Shape i={k} />
                <input maxLength={120} placeholder={k < 2 ? `Answer ${k + 1}` : `Answer ${k + 1} (optional)`} value={o} onChange={(e) => setQ({ options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} />
                <button className={`mark ${q.correct.includes(k) ? 'on' : ''}`} title="Mark as correct" aria-pressed={q.correct.includes(k)}
                  onClick={() => setQ({ correct: q.correct.includes(k) ? q.correct.filter((c) => c !== k) : [...q.correct, k] })}><Glyph n="check" size={18} /></button>
              </div>))}</div>}
            {q.type === 'tf' && <div className="tiles edit two">{['True', 'False'].map((o, k) => (
              <button key={k} className={`tile tfpick ${q.correct[0] === k ? 'correct' : ''}`} style={tileStyle(k)} onClick={() => setQ({ correct: [k] })}>
                <Shape i={k} /><span>{o}</span><span className={`mark ${q.correct[0] === k ? 'on' : ''}`}><Glyph n="check" size={18} /></span>
              </button>))}</div>}
            {q.type === 'type' && <div className="accept">
              <p className="small">Accepted answers — players must type one of these. Capitals, extra spaces and punctuation at the ends don’t matter.</p>
              {q.accept.map((a, k) => (
                <div key={k} className="row"><input className="input" maxLength={60} placeholder={k ? 'Another accepted spelling' : 'Correct answer'} value={a} onChange={(e) => setQ({ accept: q.accept.map((x, j) => (j === k ? e.target.value : x)) })} />
                  {q.accept.length > 1 && <button className="iconbtn sm" aria-label="Remove" onClick={() => setQ({ accept: q.accept.filter((_, j) => j !== k) })}><X size={16} /></button>}</div>))}
              {q.accept.length < 6 && <button className="btn sm ghost" onClick={() => setQ({ accept: [...q.accept, ''] })}><Plus size={16} />Another accepted answer</button>}
            </div>}
            {problems(q) && <div className="ed-warn">{problems(q)}</div>}
          </div>
        </main>

        <aside className="ed-side">
          <label>Question type</label>
          <select className="input" value={q.type} onChange={(e) => switchType(e.target.value)}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <label>Time limit</label>
          <div className="chips">{TIMES.map((t) => <button key={t} className={`chip ${q.time === t ? 'on' : ''}`} onClick={() => setQ({ time: t })}>{t}s</button>)}</div>
          <label>Points</label>
          <div className="chips">{[['standard', 'Standard'], ['double', 'Double'], ['none', 'No points']].map(([k, v]) => <button key={k} className={`chip ${q.points === k ? 'on' : ''}`} onClick={() => setQ({ points: k })}>{v}</button>)}</div>
          <div className="ed-tools">
            <button className="btn sm" onClick={() => move(-1)} disabled={sel === 0}><ArrowUp size={15} />Up</button>
            <button className="btn sm" onClick={() => move(1)} disabled={sel === qs.length - 1}><ArrowDown size={15} />Down</button>
            <button className="btn sm" onClick={dup}><Copy size={15} />Duplicate</button>
            <button className="btn sm danger" onClick={del}><Trash2 size={15} />Delete</button>
          </div>
          <p className="tiny muted">Press Ctrl+S (or Cmd+S) to save. Correct answers never reach players' phones before the reveal.</p>
        </aside>
      </div>

      {showSettings && <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setShowSettings(false)}>
        <div className="modal">
          <h2>Quiz settings</h2>
          <label>Title</label>
          <input className="input" autoFocus maxLength={100} placeholder="e.g. Solar System Showdown" value={z.title} onChange={(e) => patch({ title: e.target.value })} />
          <label>Description (optional)</label>
          <textarea className="input" maxLength={500} rows={2} placeholder="What is this quiz about?" value={z.description} onChange={(e) => patch({ description: e.target.value })} />
          <label>Icon</label>
          <div className="icons">{QUIZ_ICONS.map((e) => <button key={e} aria-label={e} className={z.emoji === e ? 'on' : ''} onClick={() => patch({ emoji: e })}><QuizIcon k={e} size={20} /></button>)}</div>
          <label>Theme</label>
          <div className="themes">{Object.entries(THEMES).map(([k, [a, b]]) => <button key={k} title={k} className={z.theme === k ? 'on' : ''} style={{ background: `linear-gradient(135deg,${a},${b})` }} onClick={() => patch({ theme: k })}><span>{THEME_NAMES[k]}</span></button>)}</div>
          <label>Who can find it?</label>
          <div className="seg small">
            <button className={z.visibility === 'private' ? 'on' : ''} onClick={() => patch({ visibility: 'private' })}><Lock size={15} />Only me</button>
            <button className={z.visibility === 'public' ? 'on' : ''} onClick={() => patch({ visibility: 'public' })}><Globe size={15} />Public in Discover</button>
          </div>
          <p className="tiny muted">Anyone can host a public quiz, but its answers stay hidden. Nobody can read them before a game.</p>
          <div className="row end"><button className="btn primary" onClick={() => setShowSettings(false)}>Done</button></div>
        </div>
      </div>}
    </div>
  );
}
