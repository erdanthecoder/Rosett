import { useEffect, useState } from 'react';
import { MODES, rpc, go, THEMES, fmt, RESOURCES_URL } from '../lib.js';
import { useApp, TopBar, Shape, tileStyle } from '../ui.jsx';

export default function Home({ pin: preset }) {
  const { user } = useApp();
  const [pin, setPin] = useState(preset || '');
  const [lib, setLib] = useState(null);
  useEffect(() => { rpc('quiz_library', { search: '', lim: 8 }).then(setLib).catch(() => setLib([])); }, []);
  const saved = (() => { try { return JSON.parse(localStorage.getItem('rq-player') || 'null'); } catch { return null; } })();

  function submit(e) {
    e.preventDefault();
    const p = pin.replace(/\D/g, '');
    if (p.length === 6) go(`join/${p}`);
  }
  return (
    <div className="home">
      <TopBar />
      <section className="hero">
        <div className="floaters" aria-hidden="true">{[0, 1, 2, 3, 0, 1, 2, 3].map((i, k) => <span key={k} className={`fl f${k}`} style={tileStyle(i)}><Shape i={i} size={34} /></span>)}</div>
        <div className="hero-copy">
          <h1>Play live.<br /><span className="grad">Learn loud.</span></h1>
          <p>Rosett Quizzing turns any quiz into a live game show. One big screen, everyone’s phones, five ways to win.</p>
        </div>
        <form className="pincard" onSubmit={submit}>
          <label htmlFor="pin">Game PIN</label>
          <input id="pin" className="pin-input" inputMode="numeric" autoComplete="off" maxLength={7} placeholder="123 456" value={pin}
            onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 6); setPin(d.length > 3 ? `${d.slice(0, 3)} ${d.slice(3)}` : d); }} autoFocus />
          <button className="btn big primary block" disabled={pin.replace(/\D/g, '').length !== 6}>Enter</button>
          {saved?.player_id && <button type="button" className="btn ghost block" onClick={() => go('play')}>Rejoin my last game</button>}
          <div className="or">want to run a game?</div>
          <a className="btn block" href={user ? '#/library' : '#/login'}>{user ? 'Host or create a quiz' : 'Sign in to host'}</a>
        </form>
      </section>

      <section className="modes-sec">
        <h2>Five games. One quiz.</h2>
        <p className="sub">Write your questions once, then pick how to play them.</p>
        <div className="modes">
          {Object.entries(MODES).map(([k, m], i) => (
            <div key={k} className="modecard" style={{ '--mc': m.color, animationDelay: `${i * 80}ms` }}>
              <div className="mc-emoji">{m.emoji}</div>
              <h3>{m.name}</h3><span className="mc-tag">{m.tag}</span>
              <p>{m.blurb}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="how">
        <div><b>1</b><h3>Make a quiz</h3><p>Multiple choice, true / false or type-the-answer. Set timers and double points.</p></div>
        <div><b>2</b><h3>Host it live</h3><p>Pick a game mode. A PIN appears on your big screen.</p></div>
        <div><b>3</b><h3>Everyone joins</h3><p>Players type the PIN on any phone. No account needed.</p></div>
      </section>

      {!!lib?.length && <section className="popular">
        <h2>Popular right now</h2>
        <div className="qgrid">{lib.map((q) => (
          <a key={q.id} className="qcard" href={user ? `#/host/${q.id}` : '#/login'} style={{ '--g1': THEMES[q.theme]?.[0], '--g2': THEMES[q.theme]?.[1] }}>
            <div className="qcover"><span>{q.emoji}</span><small>{q.count} Qs</small></div>
            <div className="qbody"><b>{q.title}</b><span className="muted small">by {q.author || 'someone'}{q.verified ? ' ✔' : ''} · {fmt(q.plays)} plays</span></div>
          </a>))}</div>
      </section>}

      <footer className="foot">Rosett Quizzing · part of <a href={RESOURCES_URL}>Rosett</a> · scores are checked on the server, so nobody can cheat their way to the top.</footer>
    </div>
  );
}
