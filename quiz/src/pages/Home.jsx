import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { MODES, rpc, go, THEMES, fmt, RESOURCES_URL } from '../lib.js';
import { useApp, TopBar, Shape, tileStyle, QuizIcon, Avatar, ModeArt, Logo, rosettePath } from '../ui.jsx';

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
          <h1>Turn the lesson into <mark>the main event.</mark></h1>
          <p>Questions on the big screen, answers on every phone. Five ways to play, live scores, and a podium the whole room waits for.</p>
          <form className="ticket" onSubmit={submit}>
            <label htmlFor="pin">Got a game PIN?</label>
            <div className="ticket-row">
              <input id="pin" inputMode="numeric" autoComplete="off" maxLength={7} placeholder="000 000" value={pin}
                onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 6); setPin(d.length > 3 ? `${d.slice(0, 3)} ${d.slice(3)}` : d); }} autoFocus />
              <button className="btn primary big" disabled={digits.length !== 6}>Enter <ArrowRight size={20} strokeWidth={2.6} /></button>
            </div>
          </form>
          <div className="hero-links">
            {saved?.player_id && <button type="button" className="textlink" onClick={() => go('play')}>Rejoin your last game</button>}
            <a className="textlink" href={user ? '#/library' : '#/login'}>{user ? 'Host a game' : 'Teachers: sign in to host'} <ArrowRight size={16} /></a>
          </div>
        </div>
        <Scene />
      </section>

      <Ticker />

      <section className="band">
        <div className="sec-head"><span className="kicker">Game modes</span><h2>One quiz. Five ways to win.</h2><p>Write your questions once. Pick how the room plays them every time you host.</p></div>
        <div className="modes">
          {Object.entries(MODES).map(([k, m], i) => (
            <article key={k} className="modecard" style={{ '--mc': m.color }}>
              <div className="mc-art"><span className="mc-no">0{i + 1}</span><ModeArt mode={k} /></div>
              <div className="mc-body"><h3>{m.name}</h3><span className="mc-tag">{m.tag}</span><p>{m.blurb}</p></div>
            </article>
          ))}
        </div>
      </section>

      <section className="band how">
        <div className="sec-head"><span className="kicker">How it works</span><h2>Ready in the time it takes to take the register.</h2></div>
        <ol className="steps">
          <li><b>1</b><h3>Write</h3><p>Multiple choice, true or false, or type the answer. Set a timer, mark the big ones for double points.</p></li>
          <li><b>2</b><h3>Host</h3><p>Choose a mode and put it on the projector. A PIN and a QR code bring everyone in.</p></li>
          <li><b>3</b><h3>Play</h3><p>Players pick a nickname and a character on any phone. No accounts, nothing to install.</p></li>
        </ol>
      </section>

      {!!lib?.length && <section className="band">
        <div className="sec-head"><span className="kicker">From the community</span><h2>Ready to host</h2><p>Run any of these now, or copy one and make it yours.</p></div>
        <div className="qgrid">{lib.map((q) => <QuizCard key={q.id} q={q} href={user ? `#/host/${q.id}` : '#/login'} />)}</div>
      </section>}

      <footer className="foot">
        <div className="foot-brand"><Logo size={36} /><div><b>Rosett Quizzing</b><span>Scores are worked out on the server, so every leaderboard is fair.</span></div></div>
        <a className="textlink light" href={RESOURCES_URL}>Rosett Resources <ArrowRight size={16} /></a>
      </footer>
    </div>
  );
}

function Ticker() {
  const items = Object.values(MODES).map((m) => m.name).concat(['Live scores', 'Answer streaks', 'Podium finish']);
  const row = items.map((t) => <span key={t}>{t}<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={rosettePath(12, 12, 8.5, 10)} fill="#FFC83D" /></svg></span>);
  return <div className="ticker" aria-hidden="true"><div className="ticker-run">{row}{row}</div></div>;
}

export function QuizCard({ q, href, onClick, children, count }) {
  const [a, b] = THEMES[q.theme] || THEMES.grape;
  const n = count ?? q.count ?? q.questions?.length ?? 0;
  const Tag = href ? 'a' : 'div';
  return (
    <Tag className="qcard" href={href} style={{ '--g1': a, '--g2': b }}>
      <div className="qcover" onClick={onClick}>
        <span className="qicon"><QuizIcon k={q.emoji} size={30} stroke={2.4} /></span>
        <small>{n} Q</small>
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

// the hero illustration: a game in progress on the big screen, a phone, and the cast
function Scene() {
  const opts = ['Mercury', 'Venus', 'Mars', 'Jupiter'];
  return (
    <div className="scene" aria-hidden="true">
      <div className="sc-screen">
        <div className="sc-top"><span>Blitz</span><span>4 / 10</span></div>
        <div className="sc-q">Which planet is known as the Red Planet?</div>
        <div className="sc-mid"><span className="sc-timer"><svg viewBox="0 0 60 60"><path d={rosettePath(30, 30, 24, 12)} /></svg><b>12</b></span><span className="sc-count"><b>18</b>answers</span></div>
        <div className="sc-tiles">{opts.map((o, i) => <div key={o} className="sc-tile" style={tileStyle(i)}><Shape i={i} size={16} />{o}</div>)}</div>
      </div>
      <div className="sc-phone"><div className="sc-ok"><span className="stamp">Correct</span><b>+864</b><em>3 in a row</em></div></div>
      <span className="sc-char c1"><Avatar k="c0" size={74} /></span>
      <span className="sc-char c2"><Avatar k="c6" size={64} /></span>
      <span className="sc-char c3"><Avatar k="c3" size={58} /></span>
      <span className="sc-sticker">1st place</span>
    </div>
  );
}
