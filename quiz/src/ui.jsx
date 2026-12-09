import { createContext, useContext, useEffect, useState } from 'react';
import { TILE, TEAMS, MODES, ranked, teamScores, fmt, isMuted, setMuted, RESOURCES_URL, go } from './lib.js';

export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export const Logo = ({ size = 34 }) => <img src="./logo.svg" width={size} height={size} alt="" />;

export function Brand({ small }) {
  return <a className={`brand ${small ? 'small' : ''}`} href="#/"><Logo size={small ? 30 : 38} /><span><b>Rosett</b><i>Quizzing</i></span></a>;
}

/* ---------- answer tile shapes ---------- */
const SHAPES = {
  star: <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 17.2l-5.9 3.3 1.3-6.6-4.9-4.5 6.6-.8z" />,
  moon: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />,
  hex: <path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z" />,
  clover: <path d="M12 11.2a4.2 4.2 0 1 1 0-8.4 4.2 4.2 0 0 1 0 8.4zm0 1.6a4.2 4.2 0 1 1 0 8.4 4.2 4.2 0 0 1 0-8.4zM11.2 12a4.2 4.2 0 1 1-8.4 0 4.2 4.2 0 0 1 8.4 0zm1.6 0a4.2 4.2 0 1 1 8.4 0 4.2 4.2 0 0 1-8.4 0z" />,
  check: <path d="M4.5 12.5l5 5L19.5 7" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />,
  cross: <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />,
};
export const Shape = ({ i, size = 28 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{SHAPES[TILE[i % 4].shape]}</svg>;
export const Glyph = ({ n, size = 22 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{SHAPES[n]}</svg>;
export const tileStyle = (i) => ({ '--tc': TILE[i % 4].color });

/* ---------- timer ring ---------- */
export function TimerRing({ left, total, size = 120 }) {
  const r = size / 2 - 8; const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, total ? left / total : 0));
  const urgent = left <= 5;
  return (
    <div className={`timer ${urgent ? 'urgent' : ''}`} style={{ width: size, height: size }}>
      <svg width={size} height={size}><circle cx={size / 2} cy={size / 2} r={r} className="track" />
        <circle cx={size / 2} cy={size / 2} r={r} className="bar" strokeDasharray={c} strokeDashoffset={c * (1 - p)} transform={`rotate(-90 ${size / 2} ${size / 2})`} /></svg>
      <b>{Math.ceil(Math.max(0, left))}</b>
    </div>
  );
}

/* ---------- scoreboards ---------- */
export function Leaderboard({ players, mode, settings, limit = 5, me }) {
  if (mode === 'teams') return <TeamBars players={players} n={settings?.teams || 2} />;
  if (mode === 'rocket') return <RocketTrack players={players} goal={settings?.goal || 10} limit={Math.max(limit, 8)} me={me} />;
  const list = ranked(players, mode).slice(0, limit);
  return (
    <ol className="board">
      {list.map((p, i) => (
        <li key={p.id} className={`${p.id === me ? 'me' : ''} ${p.eliminated ? 'out' : ''}`} style={{ animationDelay: `${i * 70}ms` }}>
          <span className="rank">{i + 1}</span><span className="av">{p.avatar}</span><span className="nick">{p.nickname}</span>
          {p.streak >= 3 && <span className="flame" title={`${p.streak} in a row`}>🔥{p.streak}</span>}
          {mode === 'survival' && <Hearts n={p.lives} max={settings?.lives || 3} />}
          <span className="pts">{mode === 'gold' ? `💰 ${fmt(p.score)}` : fmt(p.score)}</span>
        </li>
      ))}
    </ol>
  );
}

export const Hearts = ({ n, max }) => <span className="hearts" aria-label={`${n} lives`}>{Array.from({ length: max }, (_, i) => <i key={i} className={i < n ? 'on' : ''}>♥</i>)}</span>;

export function RocketTrack({ players, goal, limit = 10, me }) {
  const list = ranked(players, 'rocket').slice(0, limit);
  return (
    <div className="track-wrap">
      <div className="finish" aria-hidden="true"><span>FINISH</span></div>
      {list.map((p) => {
        const pct = Math.min(100, (p.progress / goal) * 100);
        return (
          <div key={p.id} className={`lane ${p.id === me ? 'me' : ''}`}>
            <span className="lane-name">{p.avatar} {p.nickname}</span>
            <div className="lane-track"><div className="rocket" style={{ left: `calc(${pct}% - ${pct > 0 ? 34 : 0}px)` }}><span className="flame-trail" />🚀</div></div>
            <span className="lane-n">{p.progress}/{goal}</span>
          </div>
        );
      })}
    </div>
  );
}

export function TeamBars({ players, n }) {
  const teams = teamScores(players, n);
  const max = Math.max(1, ...teams.map((t) => t.score));
  return (
    <div className="teams">
      {teams.map((t, i) => (
        <div key={t.t} className="teamrow" style={{ '--tc': t.color, animationDelay: `${i * 90}ms` }}>
          <span className="tname">{t.emoji} {t.name}<small>{t.members} players</small></span>
          <div className="tbar"><i style={{ width: `${Math.max(4, (t.score / max) * 100)}%` }} /></div>
          <b>{fmt(t.score)}</b>
        </div>
      ))}
    </div>
  );
}

export function Podium({ players, mode, settings }) {
  if (mode === 'teams') {
    const t = teamScores(players, settings?.teams || 2);
    return <div className="podium">{[1, 0, 2].map((i) => t[i] && (
      <div key={i} className={`step s${i + 1}`} style={{ '--tc': t[i].color }}>
        <div className="who"><span className="big">{t[i].emoji}</span><b>{t[i].name}</b><small>{fmt(t[i].score)} avg</small></div>
        <div className="block">{i + 1}</div></div>))}</div>;
  }
  const r = ranked(players, mode);
  return <div className="podium">{[1, 0, 2].map((i) => r[i] && (
    <div key={r[i].id} className={`step s${i + 1}`}>
      <div className="who"><span className="big">{i === 0 ? '👑' : ''}{r[i].avatar}</span><b>{r[i].nickname}</b>
        <small>{mode === 'rocket' ? `${r[i].progress} boosts` : mode === 'gold' ? `💰 ${fmt(r[i].score)}` : `${fmt(r[i].score)} pts`}</small></div>
      <div className="block">{i + 1}</div></div>))}</div>;
}

export const ModeBadge = ({ mode }) => <span className="modebadge" style={{ '--mc': MODES[mode]?.color }}>{MODES[mode]?.emoji} {MODES[mode]?.name}</span>;
export const teamOf = (i) => TEAMS[i] || TEAMS[0];

export function MuteButton() {
  const [m, setM] = useState(isMuted());
  return <button className="iconbtn" onClick={() => { setMuted(!m); setM(!m); }} aria-label={m ? 'Turn sound on' : 'Turn sound off'} title={m ? 'Sound off' : 'Sound on'}>{m ? '🔇' : '🔊'}</button>;
}

export function Modal({ onClose, children, wide }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><div className={`modal ${wide ? 'wide' : ''}`} role="dialog">{children}</div></div>;
}

export const Spinner = () => <div className="spin" role="status"><span /><span /><span /></div>;

export function TopBar({ children }) {
  const { user, signOut } = useApp();
  return (
    <header className="topbar">
      <Brand small />
      <nav className="row">
        {children}
        {user ? <>
          <a className="btn ghost sm" href="#/library">My quizzes</a>
          <button className="btn ghost sm" onClick={signOut}>Sign out</button>
        </> : <a className="btn ghost sm" href="#/login">Sign in</a>}
        <a className="btn ghost sm hide-sm" href={RESOURCES_URL}>Rosett Resources ↗</a>
      </nav>
    </header>
  );
}

export const backTo = (p) => () => go(p);
