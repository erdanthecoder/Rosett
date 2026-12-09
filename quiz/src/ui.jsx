import { createContext, useContext, useEffect, useState } from 'react';
import {
  Zap, Coins, Rocket, Heart, Users, Brain, Atom, Globe, BookOpen, FlaskConical, Palette, Music, Trophy, Leaf, Sigma,
  Landmark, Code, Dna, Languages, Volume2, VolumeX, Check, X, Flame, Crown, ExternalLink,
} from 'lucide-react';
import { TILE, TEAMS, MODES, ranked, teamScores, fmt, isMuted, setMuted, RESOURCES_URL, go, useCountUp } from './lib.js';

export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

// rosette outline: n scallops around a circle of radius r
export function rosettePath(cx, cy, r, n = 12) {
  const pt = (i) => [cx + r * Math.cos((i / n) * 2 * Math.PI - Math.PI / 2), cy + r * Math.sin((i / n) * 2 * Math.PI - Math.PI / 2)];
  const [x0, y0] = pt(0); const bump = (2 * r * Math.sin(Math.PI / n)) * 0.56;
  let d = `M${x0.toFixed(2)} ${y0.toFixed(2)}`;
  for (let i = 1; i <= n; i++) { const [x, y] = pt(i); d += `A${bump.toFixed(2)} ${bump.toFixed(2)} 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`; }
  return `${d}Z`;
}
const LOGO_ROSE = rosettePath(32, 27, 19.5, 12);
export const Logo = ({ size = 34 }) => (
  <svg className="logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <g stroke="#1A1530" strokeWidth="2.6" strokeLinejoin="round">
      <path d="M21 36 13 60l7-4 4 5 6-19z" fill="#5B9BFF" /><path d="M43 36l8 24-7-4-4 5-6-19z" fill="#5B9BFF" />
      <path d={LOGO_ROSE} fill="#FF6B4A" /><circle cx="32" cy="27" r="11" fill="#FFC83D" />
    </g>
    <path d="M32 19.5q1 6.5 7.5 7.5-6.5 1-7.5 7.5-1-6.5-7.5-7.5 6.5-1 7.5-7.5z" fill="#1A1530" />
  </svg>
);
export function Brand({ small, light }) {
  return <a className={`brand ${small ? 'small' : ''} ${light ? 'light' : ''}`} href="#/" aria-label="Rosett Quizzing home"><Logo size={small ? 32 : 40} /><b>Rosett</b><span className="brand-tag">Quizzing</span></a>;
}

/* ---------- icons ---------- */
const QUIZ_ICON = { bolt: Zap, brain: Brain, atom: Atom, globe: Globe, book: BookOpen, flask: FlaskConical, palette: Palette, music: Music, trophy: Trophy, rocket: Rocket, leaf: Leaf, sigma: Sigma, landmark: Landmark, code: Code, dna: Dna, language: Languages };
export const QuizIcon = ({ k, size = 24, stroke = 2.2 }) => { const I = QUIZ_ICON[k] || Zap; return <I size={size} strokeWidth={stroke} aria-hidden="true" />; };
const MODE_ICON = { Zap, Coins, Rocket, Heart, Users };
export const ModeIcon = ({ mode, size = 20, stroke = 2.4 }) => { const I = MODE_ICON[MODES[mode]?.icon] || Zap; return <I size={size} strokeWidth={stroke} aria-hidden="true" />; };

/* ---------- answer shapes ---------- */
const SHAPES = {
  circle: <circle cx="12" cy="12" r="9" />,
  triangle: <path d="M12 3.2 21.4 19.6H2.6z" />,
  square: <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" />,
  diamond: <path d="M12 2.2 21.8 12 12 21.8 2.2 12z" />,
};
export const Shape = ({ i, size = 28 }) => <svg className="shape" width={size} height={size} viewBox="0 0 24 24" fill="#FFF8EC" stroke="#1A1530" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">{SHAPES[TILE[i % 4].shape]}</svg>;
export const Glyph = ({ n, size = 22 }) => (n === 'check' ? <Check size={size} strokeWidth={3.4} aria-hidden="true" /> : <X size={size} strokeWidth={3.4} aria-hidden="true" />);
export const tileStyle = (i) => ({ '--tc': TILE[i % 4].color });

/* ---------- player characters ---------- */
// 12 original characters: colour, body shape, top feature, eye style
export const CHARACTERS = [
  { name: 'Ember', c: '#F2545B', body: 'round', top: 'flame', eyes: 'dot' },
  { name: 'Tango', c: '#FF8A3D', body: 'square', top: 'ears', eyes: 'happy' },
  { name: 'Sunny', c: '#F2B705', body: 'round', top: 'rays', eyes: 'wide' },
  { name: 'Sprout', c: '#5DBB63', body: 'bean', top: 'leaf', eyes: 'dot' },
  { name: 'Reef', c: '#11A579', body: 'ghost', top: 'none', eyes: 'happy' },
  { name: 'Splash', c: '#22B8CF', body: 'round', top: 'antenna', eyes: 'wide' },
  { name: 'Indy', c: '#2F6BFF', body: 'square', top: 'antenna', eyes: 'visor' },
  { name: 'Nova', c: '#5B3DF5', body: 'bean', top: 'horns', eyes: 'dot' },
  { name: 'Plum', c: '#9B5DE5', body: 'ghost', top: 'bow', eyes: 'wide' },
  { name: 'Rosie', c: '#E0569B', body: 'round', top: 'bears', eyes: 'happy' },
  { name: 'Cocoa', c: '#9C6B4E', body: 'square', top: 'bears', eyes: 'dot' },
  { name: 'Storm', c: '#4A5873', body: 'bean', top: 'ears', eyes: 'visor' },
];
const charOf = (k) => CHARACTERS[+(String(k || '').match(/^c(\d{1,2})$/)?.[1] ?? NaN)] || null;

export function Avatar({ k, name = '', size = 40, ring }) {
  const ch = charOf(k) || CHARACTERS[[...name].reduce((s, x) => s + x.charCodeAt(0), 0) % 12];
  const dark = 'rgba(0,0,0,.22)';
  const body = {
    round: <circle cx="32" cy="37" r="22" />,
    square: <rect x="11" y="16" width="42" height="42" rx="14" />,
    bean: <ellipse cx="32" cy="37" rx="19" ry="23" />,
    ghost: <path d="M12 58V34a20 20 0 0 1 40 0v24l-6.7-4.6-6.6 4.6-6.7-4.6-6.7 4.6-6.6-4.6z" />,
  }[ch.body];
  const top = {
    none: null,
    flame: <path d="M32 4c4 6 9 8 6 15-2 4-10 4-12 0-2-5 3-7 6-15z" fill="#FFC531" />,
    ears: <><path d="M14 26 15 8l13 11z" /><path d="M50 26 49 8 36 19z" /></>,
    rays: <g stroke={ch.c} strokeWidth="4" strokeLinecap="round"><path d="M32 4v7M14 10l4 6M50 10l-4 6" /></g>,
    leaf: <><path d="M32 16v-6" stroke="#2E7D32" strokeWidth="3" strokeLinecap="round" /><path d="M32 10c0-6 6-9 12-8-1 7-6 10-12 8z" fill="#2E7D32" /></>,
    antenna: <><path d="M32 16V6" stroke={ch.c} strokeWidth="3.5" strokeLinecap="round" /><circle cx="32" cy="6" r="4.5" fill="#FFC531" /></>,
    horns: <><path d="M18 22 13 7l11 9z" fill="#FFE8A3" /><path d="M46 22l5-15-11 9z" fill="#FFE8A3" /></>,
    bow: <path d="M32 15l-11-7v14zM32 15l11-7v14z" fill="#FF8FC2" stroke="rgba(0,0,0,.15)" />,
    bears: <><circle cx="16" cy="18" r="7.5" /><circle cx="48" cy="18" r="7.5" /></>,
  }[ch.top];
  const eyes = {
    dot: <><circle cx="24" cy="36" r="5.4" fill="#fff" /><circle cx="40" cy="36" r="5.4" fill="#fff" /><circle cx="25" cy="37" r="2.8" fill="#151A2E" /><circle cx="41" cy="37" r="2.8" fill="#151A2E" /></>,
    wide: <><circle cx="24" cy="35" r="7" fill="#fff" /><circle cx="40" cy="35" r="7" fill="#fff" /><circle cx="25.5" cy="36" r="3.6" fill="#151A2E" /><circle cx="41.5" cy="36" r="3.6" fill="#151A2E" /><circle cx="26.5" cy="34.5" r="1.2" fill="#fff" /><circle cx="42.5" cy="34.5" r="1.2" fill="#fff" /></>,
    happy: <g fill="none" stroke="#151A2E" strokeWidth="3.2" strokeLinecap="round"><path d="M19 37q5-6 10 0M35 37q5-6 10 0" /></g>,
    visor: <><rect x="16" y="29" width="32" height="12" rx="6" fill="#151A2E" /><rect x="20" y="32" width="9" height="4" rx="2" fill="#7FE3FF" /><rect x="35" y="32" width="9" height="4" rx="2" fill="#7FE3FF" /></>,
  }[ch.eyes];
  return (
    <svg className={`avatar ${ring ? 'ring' : ''}`} width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={ch.name}>
      <g fill={ch.c} stroke="#1A1530" strokeWidth="2.6" strokeLinejoin="round">{top}{body}</g>
      <ellipse cx="32" cy="50" rx="11" ry="6" fill="rgba(255,255,255,.22)" />
      {eyes}
      <path d="M28 46q4 3 8 0" fill="none" stroke={dark} strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="17" cy="44" r="3" fill="rgba(255,255,255,.28)" /><circle cx="47" cy="44" r="3" fill="rgba(255,255,255,.28)" />
    </svg>
  );
}
export const charName = (k) => charOf(k)?.name || '';

/* ---------- timer ring ---------- */
export function TimerRing({ left, total, size = 120 }) {
  const r = size / 2 - 6; const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, total ? left / total : 0));
  return (
    <div className={`timer ${left <= 5 ? 'urgent' : ''}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} className="track" />
        <circle cx={size / 2} cy={size / 2} r={r} className="bar" strokeDasharray={c} strokeDashoffset={c * (1 - p)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        <path className="rose" d={rosettePath(size / 2, size / 2, size / 2 - 22, 14)} />
      </svg>
      <b>{Math.ceil(Math.max(0, left))}</b>
    </div>
  );
}

/* ---------- mode illustrations ---------- */
const INK = '#1A1530'; const CREAM = '#FFF8EC';
const heart = 'M0 13C-19 1-23-13-13-20c6-4 12-1 13 4 1-5 7-8 13-4 10 7 6 21-13 33z';
export function ModeArt({ mode }) {
  const g = { stroke: INK, strokeWidth: 3.2, strokeLinejoin: 'round', strokeLinecap: 'round' };
  const art = {
    classic: <g {...g}>
      <path d="M22 40h34M14 58h44M26 76h30" fill="none" />
      <path d="M118 8 76 66h27l-13 46 48-64h-28l16-40z" fill={CREAM} />
      <circle cx="164" cy="30" r="6" fill={INK} /><circle cx="172" cy="92" r="4" fill={INK} />
    </g>,
    gold: <g {...g}>{[[62, 3], [100, 5], [138, 4]].map(([x, h]) => Array.from({ length: h }, (_, i) => {
      const y = 100 - i * 11; return <g key={`${x}-${i}`}><path d={`M${x - 22} ${y}v6a22 7 0 0 0 44 0v-6`} fill="#E0A100" /><ellipse cx={x} cy={y} rx="22" ry="7" fill="#FFE9A8" /></g>;
    }))}<path d="M160 18l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill={CREAM} /></g>,
    rocket: <g {...g}>
      <path d="M20 96c18-6 30-18 40-30" fill="none" strokeDasharray="2 10" />
      <g transform="translate(92 58) rotate(50)">
        <path d="M-7 26 0 46l7-20z" fill="#FFC83D" />
        <path d="M-11 10-22 28l11-2zM11 10l11 18-11-2z" fill="#FF6B4A" />
        <path d="M0-34c15 12 15 40 11 60h-22c-4-20-4-48 11-60z" fill={CREAM} />
        <circle cx="0" cy="-6" r="6.5" fill="#5B9BFF" />
      </g>
      <path d="M156 14v92" fill="none" />
      <rect x="158" y="16" width="24" height="36" fill={CREAM} />
      <g stroke="none" fill={INK}>{[0, 1, 2].map((r) => [0, 1].map((c) => (r + c) % 2 ? null : <rect key={`${r}${c}`} x={158 + c * 12} y={16 + r * 12} width="12" height="12" />))}</g>
      <rect x="158" y="16" width="24" height="36" fill="none" />
    </g>,
    survival: <g {...g}>
      <g transform="translate(52 58) scale(1.35)"><path d={heart} fill={CREAM} /></g>
      <g transform="translate(100 58) scale(1.35)"><path d={heart} fill={CREAM} /></g>
      <g transform="translate(148 58) scale(1.35)"><path d={heart} fill="none" strokeDasharray="4 5" /><path d="M0-14 4-5-3 2 3 10" fill="none" /></g>
    </g>,
    teams: <g {...g}>
      <path d="M44 108 70 14M156 108 130 14" fill="none" />
      <path d="M70 14l40 14-46 18z" fill="#FF6B4A" /><path d="M130 14 90 28l46 18z" fill="#5B9BFF" />
      <circle cx="100" cy="80" r="20" fill={CREAM} />
      <text x="100" y="87.5" textAnchor="middle" fontSize="20" fontWeight="800" fill={INK} stroke="none" fontFamily="'Bricolage Grotesque Variable', sans-serif">VS</text>
    </g>,
  }[mode];
  return <svg className="modeart" viewBox="0 0 200 120" aria-hidden="true">{art}</svg>;
}

/* ---------- scoreboards ---------- */
const Num = ({ v, from }) => fmt(useCountUp(v, 1000, from));
const ROW = 66;

// Leaderboard that first shows the order before this question, then slides players into their new places.
export function Leaderboard({ players, mode, settings, limit = 5, me, qIndex, animate }) {
  const [after, setAfter] = useState(!animate);
  useEffect(() => { if (!animate) return; const t = setTimeout(() => setAfter(true), 900); return () => clearTimeout(t); }, [animate]);
  if (mode === 'teams') return <TeamBars players={players} n={settings?.teams || 2} />;
  if (mode === 'rocket') return <RocketTrack players={players} goal={settings?.goal || 10} limit={Math.max(limit, 8)} me={me} />;
  const prevScore = (p) => p.score - (p.last_q === qIndex ? p.last_points || 0 : 0);
  const now = ranked(players, mode);
  const before = [...players].sort((a, b) => (mode === 'survival' ? a.eliminated - b.eliminated : 0) || prevScore(b) - prevScore(a));
  const order = after ? now : before;
  const shown = now.slice(0, limit).map((p) => p.id);
  const pos = Object.fromEntries(order.map((p, i) => [p.id, i]));
  return (
    <ol className="board" style={{ height: Math.min(limit, now.length) * ROW }}>
      {now.slice(0, limit).concat(before.filter((p) => pos[p.id] < limit && !shown.includes(p.id))).map((p) => {
        const i = pos[p.id]; const gone = i >= limit;
        const gain = p.last_q === qIndex ? p.last_points || 0 : 0;
        return (
          <li key={p.id} className={`${p.id === me ? 'me' : ''} ${p.eliminated ? 'out' : ''} ${i === 0 ? 'first' : ''}`} style={{ top: Math.min(i, limit) * ROW, opacity: gone ? 0 : 1 }}>
            <span className="rank">{i + 1}</span><Avatar k={p.avatar} name={p.nickname} size={40} /><span className="nick">{p.nickname}</span>
            {p.streak >= 2 && <span className="streak" title={`${p.streak} correct in a row`}><Flame size={16} strokeWidth={2.6} />{p.streak}</span>}
            {mode === 'survival' && <Hearts n={p.lives} max={settings?.lives || 3} />}
            {animate && gain > 0 && <span className="gain">+{fmt(gain)}</span>}
            <span className="pts">{mode === 'gold' && <Coins size={18} strokeWidth={2.6} />}<Num v={p.score} from={animate ? prevScore(p) : p.score} /></span>
          </li>
        );
      })}
    </ol>
  );
}

export const Hearts = ({ n, max, size = 18 }) => (
  <span className="hearts" aria-label={`${n} of ${max} lives`}>{Array.from({ length: max }, (_, i) => <Heart key={i} size={size} strokeWidth={2.4} className={i < n ? 'on' : ''} fill={i < n ? 'currentColor' : 'none'} />)}</span>
);

export function RocketTrack({ players, goal, limit = 10, me }) {
  const list = ranked(players, 'rocket').slice(0, limit);
  return (
    <div className="track-wrap">
      {list.map((p, i) => {
        const pct = Math.min(100, (p.progress / goal) * 100);
        return (
          <div key={p.id} className={`lane ${p.id === me ? 'me' : ''}`}>
            <span className="lane-name"><b>{i + 1}</b><Avatar k={p.avatar} name={p.nickname} size={30} />{p.nickname}</span>
            <div className="lane-track"><i style={{ width: `${pct}%` }} /><span className="rocket" style={{ left: `${pct}%` }}><Rocket size={22} strokeWidth={2.4} /></span></div>
            <span className="lane-n">{p.progress}<small>/{goal}</small></span>
          </div>
        );
      })}
      <div className="finish" aria-hidden="true" />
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
          <span className="tname">{t.name} team<small>{t.members} player{t.members === 1 ? '' : 's'}</small></span>
          <div className="tbar"><i style={{ width: `${Math.max(3, (t.score / max) * 100)}%` }} /></div>
          <b><Num v={t.score} /></b>
        </div>
      ))}
    </div>
  );
}

// Podium revealed in order: 3rd, 2nd, then the winner (stage 0..3)
export function Podium({ players, mode, settings, stage = 3 }) {
  if (mode === 'teams') {
    const t = teamScores(players, settings?.teams || 2);
    return <div className="podium">{[1, 0, 2].map((i) => t[i] && (
      <div key={i} className={`step s${i + 1} ${stage >= 3 - i ? 'in' : ''}`} style={{ '--tc': t[i].color }}>
        <div className="who">{i === 0 && <Crown className="crown" size={40} strokeWidth={2.2} />}<span className="teamdot" /><b>{t[i].name} team</b><small>{fmt(t[i].score)} average</small></div>
        <div className="block">{i + 1}</div></div>))}</div>;
  }
  const r = ranked(players, mode);
  return <div className="podium">{[1, 0, 2].map((i) => r[i] && (
    <div key={r[i].id} className={`step s${i + 1} ${stage >= 3 - i ? 'in' : ''}`}>
      <div className="who">{i === 0 && <Crown className="crown" size={40} strokeWidth={2.2} />}<Avatar k={r[i].avatar} name={r[i].nickname} size={i === 0 ? 96 : 76} /><b>{r[i].nickname}</b>
        <small>{mode === 'rocket' ? `${r[i].progress} boosts` : mode === 'gold' ? `${fmt(r[i].score)} gold` : `${fmt(r[i].score)} points`}</small></div>
      <div className="block">{i + 1}</div></div>))}</div>;
}

export const ModeBadge = ({ mode }) => <span className="modebadge" style={{ '--mc': MODES[mode]?.color }}><ModeIcon mode={mode} size={16} />{MODES[mode]?.name}</span>;
export const teamOf = (i) => TEAMS[i] || TEAMS[0];

export function MuteButton() {
  const [m, setM] = useState(isMuted());
  return <button className="iconbtn" onClick={() => { setMuted(!m); setM(!m); }} aria-label={m ? 'Turn sound on' : 'Turn sound off'} title={m ? 'Sound off' : 'Sound on'}>{m ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>;
}

export function Modal({ onClose, children, wide }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><div className={`modal ${wide ? 'wide' : ''}`} role="dialog">{children}</div></div>;
}

export const Spinner = () => <div className="spin" role="status" aria-label="Loading"><span /><span /><span /><span /></div>;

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
        <a className="btn ghost sm hide-sm" href={RESOURCES_URL}>Rosett Resources <ExternalLink size={14} /></a>
      </nav>
    </header>
  );
}

export const backTo = (p) => () => go(p);
