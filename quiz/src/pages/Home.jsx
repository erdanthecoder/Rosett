import { useEffect, useState } from 'react';
import { ArrowRight, Smartphone, Monitor, PenLine } from 'lucide-react';
import { MODES, rpc, go, THEMES, fmt, RESOURCES_URL } from '../lib.js';
import { useApp, TopBar, Shape, tileStyle, ModeIcon, QuizIcon, Avatar } from '../ui.jsx';

export default function Home({ pin: preset }) {
  const { user } = useApp();
  const [pin, setPin] = useState(preset || '');
  const [lib, setLib] = useState(null);
  useEffect(() => { rpc('quiz_library', { search: '', lim: 8 }).then(setLib).catch(() => setLib([])); }, []);
  const saved = (() => { try { return JSON.parse(localStorage.getItem('rq-player') || 'null'); } catch { return null; } })();
  const digits = pin.replace(/\D/g, '');

  function submit(e) {
    e.preventDefault();
    if (digits.length === 6) go(`join/${digits}`);
  }
  return (
    <div className="home">
      <TopBar />
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">Live quiz games</span>
          <h1>Turn any lesson into a game show.</h1>
          <p>Put the questions on the big screen. Everyone answers on their phone. Points, streaks, rivalries and a podium at the end.</p>
          <form className="joinbar" onSubmit={submit}>
            <input aria-label="Game PIN" inputMode="numeric" autoComplete="off" maxLength={7} placeholder="Game PIN" value={pin}
              onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 6); setPin(d.length > 3 ? `${d.slice(0, 3)} ${d.slice(3)}` : d); }} autoFocus />
            <button className="btn primary big" disabled={digits.length !== 6}>Join game <ArrowRight size={20} /></button>
          </form>
          <div className="hero-links">
            {saved?.player_id && <button type="button" className="btn ghost sm" onClick={() => go('play')}>Rejoin your last game</button>}
            <a className="btn ghost sm" href={user ? '#/library' : '#/login'}>{user ? 'Host a game' : 'Sign in to host a game'} <ArrowRight size={16} /></a>
          </div>
        </div>
        <Preview />
      </section>

      <section className="band">
        <div className="sec-head"><h2>Five ways to play</h2><p>Write a quiz once. Choose how the room plays it each time.</p></div>
        <div className="modes">
          {Object.entries(MODES).map(([k, m]) => (
            <div key={k} className="modecard" style={{ '--mc': m.color }}>
              <span className="mc-icon"><ModeIcon mode={k} size={26} /></span>
              <h3>{m.name}</h3><span className="mc-tag">{m.tag}</span>
              <p>{m.blurb}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="steps">
        <div><span className="step-icon"><PenLine size={22} /></span><h3>Create</h3><p>Multiple choice, true or false, or type the answer. Set a timer and double points on the big ones.</p></div>
        <div><span className="step-icon"><Monitor size={22} /></span><h3>Host</h3><p>Pick a game mode and put it on a screen. A PIN and QR code appear for everyone to join.</p></div>
        <div><span className="step-icon"><Smartphone size={22} /></span><h3>Play</h3><p>Players join on any phone with a nickname and a character. No accounts, no downloads.</p></div>
      </section>

      {!!lib?.length && <section className="band">
        <div className="sec-head"><h2>Popular quizzes</h2><p>Host any of these right now, or copy one and make it yours.</p></div>
        <div className="qgrid">{lib.map((q) => <QuizCard key={q.id} q={q} href={user ? `#/host/${q.id}` : '#/login'} />)}</div>
      </section>}

      <footer className="foot"><span>Rosett Quizzing is part of <a href={RESOURCES_URL}>Rosett</a>.</span><span>Scores are calculated on the server, so every leaderboard is fair.</span></footer>
    </div>
  );
}

export function QuizCard({ q, href, onClick, children, count }) {
  const [a, b] = THEMES[q.theme] || THEMES.grape;
  const n = count ?? q.count ?? q.questions?.length ?? 0;
  const Tag = href ? 'a' : 'div';
  return (
    <Tag className="qcard" href={href} style={{ '--g1': a, '--g2': b }}>
      <div className="qcover" onClick={onClick}>
        <span className="qicon"><QuizIcon k={q.emoji} size={34} /></span>
        <small>{n} question{n === 1 ? '' : 's'}</small>
        {q.visibility === 'public' && <em>Public</em>}
      </div>
      <div className="qbody">
        <b>{q.title}</b>
        <span className="meta">{q.author !== undefined ? `${q.author || 'Rosett user'}${q.verified ? ' · Verified' : ''} · ` : ''}{fmt(q.plays)} play{q.plays === 1 ? '' : 's'}</span>
        {children}
      </div>
    </Tag>
  );
}

// a live preview of a game in progress, built from the real components
function Preview() {
  const opts = ['Mercury', 'Venus', 'Mars', 'Jupiter'];
  return (
    <div className="preview" aria-hidden="true">
      <div className="pv-screen">
        <div className="pv-top"><span className="pv-badge"><ModeIcon mode="classic" size={13} />Blitz</span><span className="pv-pill">Question 4 of 10</span></div>
        <div className="pv-q">Which planet is known as the Red Planet?</div>
        <div className="pv-mid"><span className="pv-timer">12</span><span className="pv-count"><b>18</b> answers</span></div>
        <div className="pv-tiles">{opts.map((o, i) => <div key={o} className="pv-tile" style={tileStyle(i)}><Shape i={i} size={16} />{o}</div>)}</div>
      </div>
      <div className="pv-phone">
        <div className="pv-ok"><Avatar k="c6" size={44} /><b>Correct</b><span>+864</span><em>3 answer streak</em></div>
      </div>
    </div>
  );
}
