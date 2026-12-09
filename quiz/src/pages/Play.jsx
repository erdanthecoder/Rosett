import { useEffect, useRef, useState } from 'react';
import { X, Flame, Coins, Rocket, Package, Monitor, Lock } from 'lucide-react';
import { rpc, go, useGame, useNow, MODES, THEMES, AVATAR_KEYS, sfx, ranked, teamScores, fmt } from '../lib.js';
import { useApp, Shape, tileStyle, Hearts, ModeBadge, MuteButton, Spinner, Glyph, teamOf, Brand, Avatar, CHARACTERS } from '../ui.jsx';
import { describe, CHEST } from './Host.jsx';

const KEY = 'rq-player';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };

export default function Play({ pin }) {
  const [session, setSession] = useState(() => { const s = load(); return pin && s?.pin !== pin ? null : s; });
  if (!session) return <Join pin={pin} onJoined={(s) => { localStorage.setItem(KEY, JSON.stringify(s)); setSession(s); go('play'); }} />;
  return <Game session={session} onLeave={() => { localStorage.removeItem(KEY); setSession(null); go(''); }} />;
}

function Join({ pin, onJoined }) {
  const [nick, setNick] = useState(localStorage.getItem('rq-nick') || '');
  const saved = localStorage.getItem('rq-avatar');
  const [avatar, setAvatar] = useState(AVATAR_KEYS.includes(saved) ? saved : AVATAR_KEYS[Math.floor(Math.random() * 12)]);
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
  const ch = CHARACTERS[+avatar.slice(1)];
  return (
    <div className="screen joinscreen">
      <Brand small light />
      <form className="joincard" onSubmit={submit}>
        <span className="pinlabel">Game PIN {pin.slice(0, 3)} {pin.slice(3)}</span>
        <div className="hero-char" key={avatar}><Avatar k={avatar} size={112} /><span>{ch.name}</span></div>
        <div className="avatars" role="radiogroup" aria-label="Choose your character">
          {AVATAR_KEYS.map((a) => <button type="button" key={a} role="radio" aria-checked={a === avatar} className={a === avatar ? 'on' : ''} onClick={() => setAvatar(a)} title={CHARACTERS[+a.slice(1)].name}><Avatar k={a} size={40} /></button>)}
        </div>
        <input className="field big" maxLength={20} placeholder="Your nickname" value={nick} onChange={(e) => setNick(e.target.value)} autoFocus autoComplete="off" aria-label="Nickname" />
        {err && <div className="alert bad">{err}</div>}
        <button className="btn big primary block" disabled={busy || nick.trim().length < 2}>{busy ? 'Joining…' : 'Join'}</button>
        <p className="tiny center-text">The host can remove inappropriate nicknames.</p>
      </form>
    </div>
  );
}

function Game({ session, onLeave }) {
  const { notify } = useApp();
  const { live, players, offset, missing } = useGame(session.game_id);
  const now = useNow(100) + offset;
  const me = players.find((p) => p.id === session.player_id);
  const [mine, setMine] = useState({}); // q_index -> my answer
  const [typed, setTyped] = useState('');
  const [sending, setSending] = useState(false);
  const [chest, setChest] = useState(null); // { pick, result }
  const [verified, setVerified] = useState(null);
  const [endShown, setEndShown] = useState(false);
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

  const lastKey = useRef('');
  useEffect(() => {
    if (!live || !me) return;
    const k = `${phase}-${qi}`;
    if (lastKey.current === k) return;
    lastKey.current = k;
    if (phase === 'question') { setTyped(''); setChest(null); }
    if (phase === 'reveal' && me.last_q === qi) { (me.last_correct ? sfx.right : sfx.wrong)(); navigator.vibrate?.(me.last_correct ? 60 : [80, 60, 80]); }
    if (phase === 'ended') { setEndShown(false); setTimeout(() => setEndShown(true), 4600); }
  });
  // someone stole from, swapped with or gifted me
  useEffect(() => {
    const ev = me?.last_event;
    if (!ev || ['robbed', 'swapped', 'gifted'].indexOf(ev.kind) < 0) return;
    const sig = JSON.stringify(ev);
    if (lastEv.current === sig) return; lastEv.current = sig;
    notify(`${ev.by} ${{ robbed: `stole ${fmt(ev.amount)} gold from you`, swapped: 'swapped gold with you', gifted: `gave you ${fmt(ev.amount)} gold` }[ev.kind]}`, ev.kind !== 'gifted');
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
    try { const r = await rpc('open_chest', { p_player: session.player_id, p_token: session.token, p_pick: pick }); setTimeout(() => { setChest({ pick, result: r }); (['lose', 'nothing'].includes(r.kind) ? sfx.bad : sfx.chest)(); }, 900); }
    catch (e) { setChest(null); notify(e.message, true); }
  }

  if (verified === false || missing) return <Gone onLeave={onLeave} text={missing ? 'This game has closed.' : 'You are no longer in this game.'} />;
  if (!live || verified === null || !me) {
    if (live && verified && players.length && !me) return <Gone onLeave={onLeave} text="The host removed you from this game." />;
    return <div className="screen center dark"><Spinner /></div>;
  }

  const [g1, g2] = THEMES[live.theme] || THEMES.grape;
  const m = MODES[live.mode];
  const team = live.mode === 'teams' ? teamOf(me.team) : null;
  const r = ranked(players, live.mode); const rank = r.findIndex((p) => p.id === me.id) + 1;
  const ahead = rank > 1 ? r[rank - 2] : null;
  const standing = () => {
    if (team) { const ts = teamScores(players, live.settings.teams); const tr = ts.findIndex((t) => t.t === me.team) + 1; return `${team.name} team is ${ordinal(tr)}`; }
    if (live.mode === 'rocket') return rank === 1 ? 'You are in the lead' : `${ordinal(rank)} place · ${ahead.progress - me.progress || 'level with'} ${ahead.progress - me.progress ? `boost${ahead.progress - me.progress === 1 ? '' : 's'} behind` : ''} ${ahead.nickname}`;
    return rank === 1 ? 'You are in first place' : `${ordinal(rank)} place · ${fmt(ahead.score - me.score)} behind ${ahead.nickname}`;
  };

  let body; let tone = '';
  if (phase === 'lobby') body = (
    <div className="pstate">
      <Avatar k={me.avatar} name={me.nickname} size={120} />
      <h1>You're in</h1><p>Look for <b>{me.nickname}</b> on the big screen.</p>
      {team && <div className="teamtag" style={{ '--tc': team.color }}>You're on the {team.name} team</div>}
      <div className="rulebox"><b>{m.name}</b><ul>{m.rules.map((x) => <li key={x}>{x}</li>)}</ul></div>
    </div>);
  else if (phase === 'question' && startsIn > 0) body = (
    <div className="pstate">
      <span className="qnum">Question {qi + 1}</span>{q.points === 'double' && <span className="double">Double points</span>}
      <h2 className="pq">{q.q}</h2><div className="readbar"><i style={{ animationDuration: `${Math.max(0.2, startsIn)}s` }} key={qi} /></div>
    </div>);
  else if (phase === 'question' && me.eliminated) body = (
    <div className="pstate"><Avatar k={me.avatar} name={me.nickname} size={96} /><h1>You're out</h1><p>Watch the big screen to see who survives.</p></div>);
  else if (phase === 'question' && answered) body = (
    <div className="pstate"><span className="lockicon"><Lock size={40} /></span><h1>Answer locked in</h1>
      <p>{mine[qi]?.text ? `You answered "${mine[qi].text}"` : 'Were you fast enough?'}</p><div className="dots"><i /><i /><i /></div></div>);
  else if (phase === 'question') body = (
    <div className="panswer">
      <div className="pqbar"><span className="ptimer" style={{ '--p': Math.max(0, left / q.time) }}>{Math.max(0, Math.ceil(left))}</span><p className="pq small">{q.q}</p></div>
      {q.type === 'type' ? (
        <form className="typeform" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) answer(null, typed.trim()); }}>
          <input className="field big" maxLength={80} autoFocus placeholder="Type your answer" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} />
          <button className="btn big primary block" disabled={!typed.trim() || sending}>Submit</button>
        </form>
      ) : (
        <div className={`tiles play ${q.options.length === 2 ? 'two' : ''}`}>
          {q.options.map((o, k) => <button key={k} className="tile" style={tileStyle(k)} onClick={() => answer(k)} disabled={sending}><Shape i={k} size={44} /><span>{o}</span></button>)}
        </div>)}
    </div>);
  else if (phase === 'reveal') {
    const mineHere = me.last_q === qi;
    const ok = mineHere && me.last_correct;
    const noAnswer = !answered && !me.eliminated;
    tone = me.eliminated && !mineHere ? '' : ok ? 'good' : 'bad';
    body = (
      <div className="pstate result">
        <span className="resicon">{ok ? <Glyph n="check" size={60} /> : <Glyph n="cross" size={60} />}</span>
        <h1 className={me.eliminated && !mineHere ? '' : 'stamp'}>{me.eliminated && !mineHere ? 'Spectating' : ok ? 'Correct' : noAnswer ? "Time's up" : 'Not quite'}</h1>
        {ok && live.mode !== 'gold' && live.mode !== 'rocket' && <div className="plus">+{fmt(me.last_points)}</div>}
        {ok && live.mode === 'rocket' && <div className="plus"><Rocket size={28} />Boost</div>}
        {ok && me.streak >= 2 && <div className="streakchip"><Flame size={18} strokeWidth={2.6} />Answer streak {me.streak}</div>}
        {!ok && q.type === 'type' && live.reveal?.accept && <p>The answer was <b>{live.reveal.accept[0]}</b></p>}
        {!ok && q.type !== 'type' && live.reveal?.correct && <p>The answer was <b>{live.reveal.correct.map((c) => q.options[c]).join(' / ')}</b></p>}
        {!ok && me.streak === 0 && me.best_streak >= 3 && mineHere && <p className="soft">Streak lost. Start a new one on the next question.</p>}
        {live.mode === 'survival' && <div className="hearts-big"><Hearts n={me.lives} max={live.settings.lives} size={30} />{me.eliminated && <p>No lives left. Well played.</p>}</div>}
        {live.mode === 'rocket' && <div className="minirace"><div className="mr-track"><i style={{ width: `${Math.min(100, (me.progress / live.settings.goal) * 100)}%` }} /></div><small>{me.progress} of {live.settings.goal} boosts</small></div>}
        {live.mode === 'gold' && ok && <Chests chest={chest} canOpen={me.chest_q === qi} onOpen={openChest} lastEvent={me.last_event} />}
        {live.mode === 'gold' && !ok && <p className="soft">No chest this time. Get the next one right.</p>}
        {live.mode !== 'gold' && <p className="standing">{standing()}</p>}
      </div>);
  } else if (phase === 'leaderboard') body = (
    <div className="pstate">
      <span className="qnum">After question {qi + 1}</span>
      <div className="rankbig">{team ? <span style={{ color: team.color }}>{team.name}</span> : ordinal(rank)}</div>
      <h1>{team ? standing() : rank === 1 ? 'In the lead' : live.mode === 'rocket' ? `${ahead.progress - me.progress} behind ${ahead.nickname}` : `${fmt(ahead.score - me.score)} behind ${ahead.nickname}`}</h1>
      <p>{live.mode === 'rocket' ? `${me.progress} boosts` : live.mode === 'gold' ? `${fmt(me.score)} gold` : `${fmt(me.score)} points`}{me.streak >= 2 ? ` · streak ${me.streak}` : ''}</p>
    </div>);
  else if (phase === 'ended') body = !endShown ? (
    <div className="pstate"><span className="lockicon"><Monitor size={40} /></span><h1>Eyes on the big screen</h1><p>The podium is being revealed…</p></div>
  ) : (
    <div className="pstate">
      <Avatar k={me.avatar} name={me.nickname} size={110} />
      <div className="rankbig">{ordinal(rank)}</div>
      <h1>{rank === 1 ? 'You won' : rank <= 3 ? 'You made the podium' : 'Game over'}</h1>
      <div className="endstats"><div><b>{me.correct}</b><span>correct</span></div><div><b>{me.best_streak}</b><span>best streak</span></div><div><b>{live.mode === 'rocket' ? me.progress : fmt(me.score)}</b><span>{live.mode === 'rocket' ? 'boosts' : live.mode === 'gold' ? 'gold' : 'points'}</span></div></div>
      <button className="btn big primary" onClick={onLeave}>Play another game</button>
    </div>);

  return (
    <div className={`stage phone phase-${phase} ${tone}`} style={{ '--g1': g1, '--g2': g2, '--mc': m.color }}>
      <header className="pbar"><ModeBadge mode={live.mode} />{me.streak >= 3 && <span className="onfire"><Flame size={14} strokeWidth={2.8} />On fire</span>}<span className="grow" /><MuteButton /><button className="iconbtn" title="Leave game" aria-label="Leave game" onClick={async () => { if (confirm('Leave this game?')) { await rpc('leave_game', { p_player: session.player_id, p_token: session.token }).catch(() => {}); onLeave(); } }}><X size={20} /></button></header>
      <main className="pmain">{body}</main>
      <footer className="pfoot" style={team ? { '--tc': team.color } : null}>
        <span className="me"><Avatar k={me.avatar} name={me.nickname} size={30} />{me.nickname}{team && <i className="tdot" />}</span>
        {live.mode === 'survival' && <Hearts n={me.lives} max={live.settings.lives} size={16} />}
        <b>{live.mode === 'rocket' ? <><Rocket size={16} />{me.progress}</> : live.mode === 'gold' ? <><Coins size={16} />{fmt(me.score)}</> : fmt(me.score)}</b>
      </footer>
    </div>
  );
}

function Chests({ chest, canOpen, onOpen, lastEvent }) {
  const result = chest?.result || (!canOpen && lastEvent && lastEvent.pick !== undefined ? lastEvent : null);
  if (result) { const I = CHEST[result.kind] || Coins; return <div className={`chestresult k-${result.kind}`}><span className="ci"><I size={34} /></span><b>You {describe(result).replace(/\btheir\b/g, 'your')}</b></div>; }
  if (!canOpen && !chest) return null;
  return (
    <div className="chests"><p><b>Choose a chest</b></p>
      <div className="row center">{[0, 1, 2].map((i) => <button key={i} className={`chest ${chest?.pick === i ? 'opening' : ''} ${chest && chest.pick !== i ? 'fade' : ''}`} onClick={() => onOpen(i)} disabled={!!chest} aria-label={`Chest ${i + 1}`}><Package size={40} strokeWidth={2} /><span>{'ABC'[i]}</span></button>)}</div>
    </div>);
}

function Gone({ text, onLeave }) {
  return <div className="screen center joinscreen"><div className="joincard"><h2>{text}</h2><button className="btn big primary block" onClick={onLeave}>Join another game</button></div></div>;
}
const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]}`;
