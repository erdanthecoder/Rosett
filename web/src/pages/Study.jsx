import { useEffect, useRef, useState } from 'react';
import { api, nice, mdInline } from '../lib.js';
import { Icon, useApp, Stamp, celebrate } from '../ui.jsx';

const L = 'ABCDEF';
const H = ({ t }) => <span dangerouslySetInnerHTML={{ __html: mdInline(t || '') }} />;

export function QuizPlayer({ questions, onFinish, resourceId, onExit }) {
  const { notify } = useApp();
  const [i, setI] = useState(0);
  const [pick, setPick] = useState(null);
  const [score, setScore] = useState(0);
  const [marks, setMarks] = useState({ got: 0, total: 0 });
  const [text, setText] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [streak, setStreak] = useState(0);
  const [shake, setShake] = useState(-1);
  const q = questions[i];
  const mcqTotal = questions.filter((x) => x.type !== 'written').length;

  function next() {
    if (i + 1 >= questions.length) { setDone(true); onFinish?.(score, mcqTotal || questions.length, marks); if (mcqTotal && score / mcqTotal >= 0.8) setTimeout(() => celebrate(), 350); return; }
    setI(i + 1); setPick(null); setText(''); setRevealed(false);
  }
  async function submitWritten() {
    if (!resourceId) { setRevealed(true); return; }
    setBusy(true);
    try { await api('submitAnswer', { id: resourceId, qIndex: q._index ?? i, answer: text }); notify('Sent to the author for assessment ✓'); setRevealed(true); }
    catch (e) { notify(nice(e), true); }
    setBusy(false);
  }

  if (done) {
    const pct = Math.round((score / Math.max(1, mcqTotal)) * 100);
    return <div className="sheet tape" style={{ padding: 32, maxWidth: 560 }}>
      <div className="row" style={{ gap: 22, marginBottom: 12, alignItems: 'center' }}>{mcqTotal > 0 && <div className="score draw" style={{ width: 110, height: 80, fontSize: 36 }}>{score}/{mcqTotal}</div>}{mcqTotal > 0 && <Stamp tone={pct >= 80 ? 'green' : pct >= 50 ? 'blue' : 'red'}>{pct >= 80 ? 'Excellent' : pct >= 50 ? 'Good work' : 'Keep going'}</Stamp>}</div>
      <h2>{mcqTotal ? (pct >= 80 ? 'You really know this.' : pct >= 50 ? 'Getting there.' : 'Not yet, and that’s fine.') : 'Practice done'}</h2>
      <p className="muted">{pct >= 80 ? 'Come back in a few days to lock it in.' : pct >= 50 ? 'Read the explanations you missed, then try again tomorrow.' : 'This is what practice is for. Re-read the notes, then try again.'}</p>
      {resourceId && questions.some((x) => x.type === 'written') && <p className="small muted">Written answers you submitted will be marked by the author — check back in My Resources → Assessments.</p>}
      <div className="row">
        <button className="btn primary" onClick={() => { setI(0); setPick(null); setScore(0); setDone(false); setRevealed(false); setText(''); }}><Icon n="refresh" />Try again</button>
        {onExit && <button className="btn" onClick={onExit}>Done</button>}
      </div>
    </div>;
  }
  if (!q) return null;
  return (
    <div className="sheet" style={{ padding: 28, maxWidth: 760 }}>
      <div className="row between small muted" style={{ marginBottom: 10 }}><span>Question {i + 1} of {questions.length}</span><span>{streak >= 2 ? <span className="streak" key={streak}>{streak} in a row!</span> : q.type === 'written' ? `Written, ${q.marks || 5} marks` : `Score ${score}`}</span></div>
      <div className="progress" style={{ marginBottom: 22 }}><i style={{ width: `${(i / questions.length) * 100}%` }} /></div>
      <h3 style={{ fontSize: 23, marginBottom: 14, whiteSpace: 'pre-wrap' }}><span className="redpen" style={{ marginRight: 8 }}>{i + 1}.</span><H t={q.q} /></h3>
      {q.type !== 'written' ? <>
        {q.options.map((o, k) => {
          const cls = pick === null ? '' : k === q.answer ? 'right' : k === pick ? 'wrong' : '';
          return <button key={k} className={`opt ${cls} ${shake === k ? 'shake' : ''}`} disabled={pick !== null} onClick={(e) => { setPick(k); if (k === q.answer) { setScore(score + 1); setStreak(streak + 1); if (streak + 1 >= 3) { const r = e.currentTarget.getBoundingClientRect(); celebrate(r.left + 30, r.top, 18); } } else { setStreak(0); setShake(k); setTimeout(() => setShake(-1), 500); } }}><span className="l">{L[k]}</span><H t={o} /></button>;
        })}
        {pick !== null && <>
          {q.explain && <div className="explain"><b>{pick === q.answer ? 'Correct! ' : 'Not quite. '}</b><H t={q.explain} /></div>}
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}><button className="btn primary" onClick={next} autoFocus>{i + 1 >= questions.length ? 'See results' : 'Next'} <Icon n="arrowR" /></button></div>
        </>}
      </> : <>
        <textarea className="input" style={{ minHeight: 150 }} value={text} onChange={(e) => setText(e.target.value)} disabled={revealed} placeholder="Explain it in your own words — this is where real understanding is built." />
        {!revealed ? <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
          <button className="btn ghost" onClick={next}>Skip</button>
          <button className="btn primary" disabled={busy || text.trim().length < 5} onClick={submitWritten}>{resourceId ? 'Submit for assessment' : 'Check against model answer'}</button>
        </div> : <>
          {(q.model || q.explain) && <div className="explain" style={{ color: 'var(--ink)', borderColor: 'var(--ink)' }}><b>Model answer: </b><span style={{ whiteSpace: 'pre-wrap' }}><H t={q.model || q.explain} /></span></div>}
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
            {!resourceId && <><button className="btn" onClick={() => { setMarks({ got: marks.got, total: marks.total + 1 }); next(); }}>I missed key points</button>
              <button className="btn primary" onClick={() => { setMarks({ got: marks.got + 1, total: marks.total + 1 }); next(); }}>I got it</button></>}
            {resourceId && <button className="btn primary" onClick={next}>Next <Icon n="arrowR" /></button>}
          </div>
        </>}
      </>}
    </div>
  );
}

export function FlashPlayer({ cards, onGrade, onDone }) {
  const [i, setI] = useState(0);
  const [flip, setFlip] = useState(false);
  const [stats, setStats] = useState({ got: 0, miss: 0 });
  const [out, setOut] = useState('');
  const busy = useRef(false);
  const c = cards[i];
  function grade(ok) {
    if (busy.current) return; busy.current = true;
    onGrade?.(c, ok);
    setStats((s) => ({ got: s.got + (ok ? 1 : 0), miss: s.miss + (ok ? 0 : 1) }));
    setOut(ok ? 'out-r' : 'out-l');
    setTimeout(() => { setFlip(false); setOut('in'); setI((x) => x + 1); if (i + 1 >= cards.length) setTimeout(() => celebrate(), 200); busy.current = false; }, 330);
  }
  useEffect(() => {
    const k = (e) => {
      if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
      if (e.code === 'Space') { e.preventDefault(); setFlip((f) => !f); }
      if (flip && e.key === 'ArrowRight') grade(true);
      if (flip && e.key === 'ArrowLeft') grade(false);
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  if (!c) return <div className="sheet tape" style={{ padding: 32, maxWidth: 560 }}>
    <Stamp tone="green">Pile done</Stamp>
    <h2 style={{ marginTop: 14 }}>Nice work.</h2>
    <p className="muted">{stats.got} known · {stats.miss} still learning. Cards you missed will come back sooner.</p>
    {onDone && <button className="btn primary" onClick={onDone}>Done</button>}
  </div>;
  return (
    <div>
      <div className="row between small muted" style={{ marginBottom: 10 }}><span>Card {i + 1} of {cards.length}</span><span>✓ {stats.got} · ↺ {stats.miss}</span></div>
      <div className="progress" style={{ marginBottom: 18 }}><i style={{ width: `${(i / cards.length) * 100}%` }} /></div>
      <div className={`flash ${flip ? 'flip' : ''} ${out}`} key={i} onClick={() => setFlip(!flip)}>
        <div className="inner">
          <div className="face"><span style={{ whiteSpace: 'pre-wrap' }}><H t={c.f} /></span><span className="hint">tap or press space to flip</span></div>
          <div className="face back"><span style={{ whiteSpace: 'pre-wrap' }}><H t={c.b} /></span></div>
        </div>
      </div>
      <div className="row" style={{ marginTop: 20, visibility: flip ? 'visible' : 'hidden' }}>
        <button className="btn" onClick={() => grade(false)}>Not yet</button>
        <button className="btn primary" onClick={() => grade(true)}>Got it</button>
      </div>
    </div>
  );
}
