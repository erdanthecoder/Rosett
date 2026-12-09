import { useEffect, useRef, useState } from 'react';
import { rpc, go, useGame, useNow, MODES, THEMES, AVATARS, sfx, confetti, ranked, teamScores, fmt } from '../lib.js';
import { useApp, Shape, tileStyle, Hearts, ModeBadge, MuteButton, Spinner, Glyph, teamOf, Logo } from '../ui.jsx';
import { describe } from './Host.jsx';

const KEY = 'rq-player';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };

export default function Play({ pin }) {
  const [session, setSession] = useState(() => { const s = load(); return pin && s?.pin !== pin ? null : s; });
  if (!session) return <Join pin={pin} onJoined={(s) => { localStorage.setItem(KEY, JSON.stringify(s)); setSession(s); go('play'); }} />;
  return <Game session={session} onLeave={() => { localStorage.removeItem(KEY); setSession(null); go(''); }} />;
}

function Join({ pin, onJoined }) {
  const [nick, setNick] = useState(localStorage.getItem('rq-nick') || '');
  const [avatar, setAvatar] = useState(localStorage.getItem('rq-avatar') || AVATARS[Math.floor(Math.random() * AVATARS.length)]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!pin) { go(''); return null; }
  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const r = await rpc('join_game', { p_pin: pin, p_nickname: nick, p_avatar: avatar });
      localStorage.setItem('rq-nick', nick.trim()); localStorage.setItem('rq-avatar', avatar);
      sfx.join(); onJoined({ ...r, pin, nickname: nick.trim(), avatar });
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  }
  return (
    <div className="screen phone joinscreen">
      <a href="#/" className="brand small"><Logo size={30} /><span><b>Rosett</b><i>Quizzing</i></span></a>
      <form className="pincard" onSubmit={submit}>
        <span className="pinlabel">Game {pin.slice(0, 3)} {pin.slice(3)}</span>
        <div className="bigavatar" key={avatar}>{avatar}</div>
        <div className="avatars">{AVATARS.map((a) => <button type="button" key={a} className={a === avatar ? 'on' : ''} onClick={() => setAvatar(a)} aria-label={`Avatar ${a}`}>{a}</button>)}</div>
        <input className="pin-input nick" maxLength={20} placeholder="Nickname" value={nick} onChange={(e) => setNick(e.target.value)} autoFocus autoComplete="off" />
        {err && <div className="alert bad">{err}</div>}
        <button className="btn big primary block" disabled={busy || nick.trim().length < 2}>{busy ? 'Joining…' : 'Let’s go!'}</button>
        <p className="tiny muted center-text">Be kind — the host can remove nicknames.</p>
      </form>
    </div>
  );
}

function Game({ session, onLeave }) {
  const { notify } = useApp();
  const { live, players, offset, missing } = useGame(session.game_id);
  const now = useNow(100) + offset;
  const me = players.find((p) => p.id === session.player_id);
  const [mine, setMine] = useState({}); // q_index -> my answer (choice / text)
  const [typed, setTyped] = useState('');
  const [sending, setSending] = useState(false);
  const [chest, setChest] = useState(null); // { pick, result }
  const [verified, setVerified] = useState(null);
  const lastEv = useRef(null);

  // confirm our token is valid (and recover our answer after a reload)
  useEffect(() => {
    rpc('player_state', { p_player: session.player_id, p_token: session.token })
      .then((s) => { setVerified(true); if (s.answer) setMine((m) => ({ ...m, [s.player.answered_q]: s.answer })); })
      .catch(() => setVerified(false));
  }, [session.player_id]); // eslint-disable-line

  const phase = live?.phase; const q = live?.question; const qi = live?.q_index;
  const startsIn = live?.q_starts_at ? (new Date(live.q_starts_at) - now) / 1000 : 0;
  const left = live?.q_ends_at ? (new Date(live.q_ends_at) - now) / 1000 : 0;
  const answered = mine[qi] !== undefined || me?.answered_q === qi;

  // reactions to phase changes
  const lastKey = useRef('');
  useEffect(() => {
    if (!live || !me) return;
    const k = `${phase}-${qi}`;
    if (lastKey.current === k) return;
    lastKey.current = k;
    if (phase === 'question') { setTyped(''); setChest(null); }
    if (phase === 'reveal' && me.last_q === qi) { if (me.last_correct) { sfx.right(); if (me.streak >= 3) confetti(40); } else sfx.wrong(); navigator.vibrate?.(me.last_correct ? 60 : [80, 60, 80]); }
    if (phase === 'ended') { const r = ranked(players, live.mode).findIndex((p) => p.id === me.id); if (r >= 0 && r < 3) { confetti(160); sfx.fanfare(); } }
  });
  // someone robbed / swapped / gifted me
  useEffect(() => {
    const ev = me?.last_event;
    if (!ev || ['robbed', 'swapped', 'gifted'].indexOf(ev.kind) < 0) return;
    const sig = JSON.stringify(ev);
    if (lastEv.current === sig) return; lastEv.current = sig;
    notify(`${ev.by} ${{ robbed: `stole 💰 ${fmt(ev.amount)} from you! 😱`, swapped: 'swapped gold with you! 🔄', gifted: `gave you 💰 ${fmt(ev.amount)} 🎁` }[ev.kind]}`, ev.kind !== 'gifted');
    if (ev.kind !== 'gifted') sfx.bad();
  }, [me?.last_event]); // eslint-disable-line

  async function answer(choice, text) {
    if (sending || answered) return;
    setSending(true); sfx.lock(); navigator.vibrate?.(20);
    setMine((m) => ({ ...m, [qi]: { choice, text } }));
    try { await rpc('submit_answer', { p_player: session.player_id, p_token: session.token, p_q: qi, p_choice: choice ?? null, p_text: text ?? null }); }
    catch (e) { if (!/already answered/i.test(e.message)) { setMine((m) => { const n = { ...m }; delete n[qi]; return n; }); notify(e.message, true); } }
    setSending(false);
  }
  async function openChest(pick) {
    if (chest) return;
    setChest({ pick });
    try { const r = await rpc('open_chest', { p_player: session.player_id, p_token: session.token, p_pick: pick }); setTimeout(() => { setChest({ pick, result: r }); (['lose', 'nothing'].includes(r.kind) ? sfx.bad : sfx.chest)(); if (['double', 'triple', 'swap', 'steal'].includes(r.kind)) confetti(60); }, 900); }
    catch (e) { setChest(null); notify(e.message, true); }
  }

  if (verified === false || missing) return <Gone onLeave={onLeave} text={missing ? 'This game has closed.' : 'You’re no longer in this game.'} />;
  if (!live || verified === null) return <div className="screen center phone"><Spinner /></div>;
  if (!me && players.length && verified) return <Gone onLeave={onLeave} text="The host removed you from this game." />;
  if (!me) return <div className="screen center phone"><Spinner /></div>;

  const [g1, g2] = THEMES[live.theme] || THEMES.grape;
  const m = MODES[live.mode];
  const team = live.mode === 'teams' ? teamOf(me.team) : null;
  const r = ranked(players, live.mode); const rank = r.findIndex((p) => p.id === me.id) + 1;
  const ahead = rank > 1 ? r[rank - 2] : null;

  let body;
  if (phase === 'lobby') body = (
    <div className="pstate">
      <div className="bigavatar bounce">{me.avatar}</div>
      <h1>You’re in!</h1><p>See your name on the big screen?</p>
      {team && <div className="teamtag" style={{ '--tc': team.color }}>{team.emoji} You’re on the <b>{team.name}</b></div>}
      <div className="rulebox"><b>{m.emoji} {m.name}</b><ul>{m.rules.map((x) => <li key={x}>{x}</li>)}</ul></div>
    </div>);
  else if (phase === 'question' && startsIn > 0) body = (
    <div className="pstate"><span className="qnum">Question {qi + 1}{q.points === 'double' ? ' · 2× POINTS' : ''}</span><h2 className="pq">{q.q}</h2><div className="bigcount small" key={Math.ceil(startsIn)}>{Math.ceil(startsIn)}</div></div>);
  else if (phase === 'question' && me.eliminated) body = (
    <div className="pstate"><div className="bigavatar">👻</div><h1>You’re out</h1><p>Spectating — cheer for the survivors!</p></div>);
  else if (phase === 'question' && answered) body = (
    <div className="pstate"><div className="locked">🔒</div><h1>Answer locked in</h1><p>{mine[qi]?.text ? `“${mine[qi].text}”` : 'Fingers crossed…'}</p><div className="dots big"><i /><i /><i /></div></div>);
  else if (phase === 'question') body = (
    <div className="panswer">
      <div className="pqbar"><span className="ptimer" style={{ '--p': Math.max(0, left / q.time) }}>{Math.max(0, Math.ceil(left))}</span><p className="pq small">{q.q}</p></div>
      {q.type === 'type' ? (
        <form className="typeform" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) answer(null, typed.trim()); }}>
          <input className="pin-input nick" maxLength={80} autoFocus placeholder="Type your answer" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} />
          <button className="btn big primary block" disabled={!typed.trim() || sending}>Submit</button>
        </form>
      ) : (
        <div className={`tiles play ${q.options.length === 2 ? 'two' : ''}`}>
          {q.options.map((o, k) => <button key={k} className="tile" style={tileStyle(k)} onClick={() => answer(k)} disabled={sending}><Shape i={k} size={40} /><span>{o}</span></button>)}
        </div>)}
    </div>);
  else if (phase === 'reveal') {
    const mineHere = me.last_q === qi;
    const ok = mineHere && me.last_correct;
    const noAnswer = !answered && !me.eliminated;
    body = (
      <div className={`pstate result ${ok ? 'good' : 'badr'}`}>
        <div className="resicon">{ok ? <Glyph n="check" size={64} /> : <Glyph n="cross" size={64} />}</div>
        <h1>{me.eliminated && !mineHere ? 'Spectating' : ok ? ['Correct!', 'Nailed it!', 'Big brain!', 'Yes!!'][qi % 4] : noAnswer ? 'Time’s up!' : 'Not this time'}</h1>
        {ok && live.mode !== 'gold' && <div className="plus">+{fmt(me.last_points)}</div>}
        {ok && me.streak >= 2 && <div className="streakchip">🔥 {me.streak} answer streak</div>}
        {!ok && q.type === 'type' && live.reveal?.accept && <p>Answer: <b>{live.reveal.accept[0]}</b></p>}
        {!ok && q.type !== 'type' && live.reveal?.correct && <p>Answer: <b>{live.reveal.correct.map((c) => q.options[c]).join(' / ')}</b></p>}
        {live.mode === 'survival' && <div className="hearts-big"><Hearts n={me.lives} max={live.settings.lives} />{me.eliminated && <p>You’re out of lives — great run!</p>}</div>}
        {live.mode === 'rocket' && <div className="minirace"><div className="mr-track"><span style={{ left: `${Math.min(100, (me.progress / live.settings.goal) * 100)}%` }}>🚀</span></div><small>{me.progress} / {live.settings.goal} boosts{ok && me.last_points ? '' : ''}</small></div>}
        {live.mode === 'gold' && ok && <Chests chest={chest} canOpen={me.chest_q === qi} onOpen={openChest} lastEvent={me.last_event} />}
        {live.mode === 'gold' && !ok && <p>No chest this round. Get the next one right!</p>}
      </div>);
  } else if (phase === 'leaderboard') body = (
    <div className="pstate">
      <span className="qnum">After question {qi + 1}</span>
      {team ? (() => { const ts = teamScores(players, live.settings.teams); const tr = ts.findIndex((t) => t.t === me.team) + 1; return <>
        <div className="rankbig" style={{ color: team.color }}>#{tr}</div><h1>{team.emoji} {team.name}</h1><p>Team average {fmt(ts[tr - 1]?.score)} · your points {fmt(me.score)}</p></>; })()
        : <><div className="rankbig">#{rank}</div><h1>{rank === 1 ? 'You’re in the lead! 👑' : `${ordinal(rank)} place`}</h1>
          <p>{live.mode === 'rocket' ? `${me.progress} boosts` : live.mode === 'gold' ? `💰 ${fmt(me.score)} gold` : `${fmt(me.score)} points`}{ahead && live.mode !== 'rocket' ? ` · ${fmt(ahead.score - me.score)} behind ${ahead.nickname}` : ''}</p></>}
    </div>);
  else if (phase === 'ended') body = (
    <div className="pstate">
      <div className="rankbig">{rank <= 3 ? ['🥇', '🥈', '🥉'][rank - 1] : `#${rank}`}</div>
      <h1>{live.winner === me.nickname ? 'You won! 🏆' : rank <= 3 ? 'On the podium!' : 'Great game!'}</h1>
      <p>{team ? `${team.emoji} ${team.name}${live.winner === `Team ${me.team + 1}` ? ' won!' : ''} · ` : ''}{me.correct} correct · best streak {me.best_streak} · {fmt(me.score)} {live.mode === 'gold' ? 'gold' : 'points'}</p>
      <button className="btn big primary" onClick={onLeave}>Play another game</button>
    </div>);

  return (
    <div className={`stage phone phase-${phase}`} style={{ '--g1': g1, '--g2': g2, '--mc': m.color }}>
      <header className="pbar"><ModeBadge mode={live.mode} /><span className="grow" /><MuteButton /><button className="iconbtn" title="Leave game" onClick={async () => { if (confirm('Leave this game?')) { await rpc('leave_game', { p_player: session.player_id, p_token: session.token }).catch(() => {}); onLeave(); } }}>✕</button></header>
      <main className="pmain">{body}</main>
      <footer className="pfoot" style={team ? { '--tc': team.color } : null}>
        <span className="me">{me.avatar} {me.nickname}{team && <i className="tdot" />}</span>
        {live.mode === 'survival' && <Hearts n={me.lives} max={live.settings.lives} />}
        <b>{live.mode === 'rocket' ? `🚀 ${me.progress}` : live.mode === 'gold' ? `💰 ${fmt(me.score)}` : fmt(me.score)}</b>
      </footer>
    </div>
  );
}

function Chests({ chest, canOpen, onOpen, lastEvent }) {
  const result = chest?.result || (!canOpen && lastEvent && lastEvent.pick !== undefined ? lastEvent : null);
  if (result) return <div className="chestresult pop"><div className="big">{{ gold: '💰', double: '✨', triple: '🤯', steal: '🦹', swap: '🔄', lose: '💸', gift: '🎁', nothing: '🕸️' }[result.kind]}</div><b>You {describe(result)}</b></div>;
  if (!canOpen && !chest) return null;
  return (
    <div className="chests"><p><b>Pick a treasure chest!</b></p>
      <div className="row center">{[0, 1, 2].map((i) => <button key={i} className={`chest ${chest?.pick === i ? 'opening' : ''} ${chest && chest.pick !== i ? 'fade' : ''}`} onClick={() => onOpen(i)} disabled={!!chest}>🧰</button>)}</div>
    </div>);
}

function Gone({ text, onLeave }) {
  return <div className="screen center phone"><div className="pincard"><h2>{text}</h2><button className="btn big primary block" onClick={onLeave}>Join another game</button></div></div>;
}
const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]}`;
