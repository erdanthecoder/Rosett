import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Play } from 'lucide-react';
import { supabase, rpc, go, MODES, THEMES } from '../lib.js';
import { useApp, TopBar, ModeArt, QuizIcon } from '../ui.jsx';

export default function HostSetup({ quizId }) {
  const { notify } = useApp();
  const [quiz, setQuiz] = useState(null);
  const [mode, setMode] = useState('classic');
  const [opts, setOpts] = useState({ goal: 0, lives: 3, teams: 2, shuffle: false });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('quizzes').select('id,title,emoji,theme,questions').eq('id', quizId).maybeSingle();
      if (data) { setQuiz({ ...data, count: data.questions.length }); return; }
      const lib = await rpc('quiz_library', { search: '', lim: 100 }).catch(() => []);
      const found = lib.find((x) => x.id === quizId);
      if (found) setQuiz(found); else { notify('Quiz not found', true); go('library'); }
    })();
  }, [quizId]); // eslint-disable-line
  const goalDefault = Math.max(3, Math.ceil((quiz?.count || 6) * 1.5));

  async function start() {
    setBusy(true);
    try {
      const g = await rpc('host_game', { p_quiz: quizId, p_mode: mode, p_settings: { ...opts, goal: opts.goal || goalDefault } });
      go(`live/${g.id}`);
    } catch (e) { notify(e.message, true); setBusy(false); }
  }
  const m = MODES[mode];
  const [g1, g2] = THEMES[quiz?.theme] || THEMES.grape;
  const val = opts[m.setting?.key] || goalDefault;
  return (
    <div className="page">
      <TopBar />
      <div className="wrap">
        <button className="btn ghost sm" onClick={() => history.back()}><ArrowLeft size={16} />Back</button>
        <div className="setup-head" style={{ '--g1': g1, '--g2': g2 }}>
          <span className="se-icon"><QuizIcon k={quiz?.emoji} size={34} /></span>
          <div><small>Hosting</small><h1>{quiz?.title || 'Loading…'}</h1><span>{quiz ? `${quiz.count} questions` : ''}</span></div>
        </div>
        <h2 className="pick">Choose a game mode</h2>
        <div className="modes pickable">
          {Object.entries(MODES).map(([k, x]) => (
            <button key={k} className={`modecard ${mode === k ? 'on' : ''}`} style={{ '--mc': x.color }} onClick={() => setMode(k)} aria-pressed={mode === k}>
              {mode === k && <span className="picked"><Check size={16} strokeWidth={3} /></span>}
              <div className="mc-art"><ModeArt mode={k} /></div>
              <div className="mc-body"><h3>{x.name}</h3><span className="mc-tag">{x.tag}</span>
                <ul>{x.rules.map((r) => <li key={r}>{r}</li>)}</ul></div>
            </button>))}
        </div>
        <div className="setup-foot" style={{ '--mc': m.color }}>
          <div className="row wrapr">
            {m.setting && <label className="slider">
              <span>{m.setting.label}<b>{val} {m.setting.unit}</b></span>
              <input type="range" min={m.setting.min} max={m.setting.key === 'goal' ? Math.max(goalDefault * 2, 10) : m.setting.max}
                value={val} onChange={(e) => setOpts({ ...opts, [m.setting.key]: +e.target.value })} />
            </label>}
            <label className="check"><input type="checkbox" checked={opts.shuffle} onChange={(e) => setOpts({ ...opts, shuffle: e.target.checked })} /> Shuffle question order</label>
          </div>
          <button className="btn primary big" disabled={busy || !quiz} onClick={start}>{busy ? 'Opening the lobby…' : <><Play size={18} fill="currentColor" />Start {m.name}</>}</button>
        </div>
      </div>
    </div>
  );
}
