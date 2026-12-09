import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Users, Lock, LockOpen, ArrowRight, SkipForward, Trophy, RotateCcw, Coins, TrendingUp, HandCoins, ArrowLeftRight, Gift, TrendingDown, Ban, HeartCrack, Keyboard, X } from 'lucide-react';
import { supabase, rpc, go, useGame, useNow, MODES, THEMES, TEAMS, sfx, music, drumroll, confetti, ranked, fmt } from '../lib.js';
import { useApp, Shape, tileStyle, TimerRing, Leaderboard, Podium, ModeBadge, MuteButton, Spinner, Glyph, Hearts, RocketTrack, TeamBars, Logo, Avatar, QuizIcon } from '../ui.jsx';

export default function Host({ gameId }) {
  const { notify } = useApp();
  const { live, players, offset, missing } = useGame(gameId);
  const [game, setGame] = useState(null);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState('');
  const now = useNow(100) + offset;
  const revealing = useRef(-1);
  const seen = useRef(new Set());
  const primaryRef = useRef(null);

  useEffect(() => {
    supabase.from('games').select('id,pin,quiz_id,mode,settings').eq('id', gameId).maybeSingle().then(({ data }) => {
      if (!data) { notify('Game not found', true); go('library'); return; }
      setGame(data);
      QRCode.toDataURL(`${window.location.origin + window.location.pathname.replace(/[^/]*$/, '')}#/join/${data.pin}`, { margin: 1, width: 360, color: { dark: '#0E1222', light: '#FFFFFF' } }).then(setQr);
    });
  }, [gameId]); // eslint-disable-line
  useEffect(() => () => music(null), []);

  // join sound
  useEffect(() => {
    let fresh = false;
    for (const p of players) if (!seen.current.has(p.id)) { seen.current.add(p.id); fresh = true; }
    if (fresh && live?.phase === 'lobby') sfx.join();
  }, [players.length]); // eslint-disable-line

  const call = async (fn, args = {}) => {
    if (busy) return; setBusy(true);
    try { return await rpc(fn, { p_game: gameId, ...args }); } catch (e) { notify(e.message, true); } finally { setBusy(false); }
  };

  const phase = live?.phase;
  const q = live?.question;
  const startsIn = live?.q_starts_at ? (new Date(live.q_starts_at) - now) / 1000 : 0;
  const left = live?.q_ends_at ? (new Date(live.q_ends_at) - now) / 1000 : 0;
  const active = players.filter((p) => !p.eliminated);
  const answered = players.filter((p) => p.answered_q === live?.q_index && !p.eliminated).length;

  // auto-reveal when time is up or everyone has answered
  useEffect(() => {
    if (phase !== 'question' || revealing.current === live.q_index) return;
    if (startsIn > 0) return;
    if (left <= -0.3 || (active.length > 0 && answered >= active.length)) {
      revealing.current = live.q_index;
      rpc('host_reveal', { p_game: gameId }).catch((e) => { revealing.current = -1; notify(e.message, true); });
    }
  });
  // music and stingers per phase
  const lastPhase = useRef('');
  useEffect(() => {
    if (!live) return;
    music(phase === 'lobby' ? 'lobby' : phase === 'question' && startsIn <= 0 ? 'question' : null);
    const k = `${phase}-${live.q_index}`;
    if (lastPhase.current === k) return;
    lastPhase.current = k;
    if (phase === 'reveal') (live.reveal?.right ? sfx.right : sfx.wrong)();
  });
  const tickRef = useRef(-1);
  useEffect(() => {
    if (phase !== 'question' || startsIn > 0) return;
    const s = Math.ceil(left);
    if (s !== tickRef.current && s > 0 && s <= 5) { tickRef.current = s; sfx.tick(); }
  });

  // keyboard: space / enter = next step
  useEffect(() => {
    const k = (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); primaryRef.current?.(); }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });

  if (missing) return <div className="screen center"><div className="emptybox"><h2>This game has closed</h2><a className="btn primary" href="#/library">Back to my quizzes</a></div></div>;
  if (!live || !game) return <div className="screen center dark"><Spinner /></div>;

  const [g1, g2] = THEMES[live.theme] || THEMES.grape;
  const m = MODES[live.mode];
  const last = live.q_index + 1 >= live.q_count;
  let primary = null; let primaryLabel = null;
  if (phase === 'lobby') { primary = () => call('host_next'); primaryLabel = <>Start game<ArrowRight size={20} /></>; }
  else if (phase === 'question' && startsIn <= 0) { primary = () => { revealing.current = live.q_index; call('host_reveal'); }; primaryLabel = <>Skip<SkipForward size={18} /></>; }
  else if (phase === 'reveal') { primary = () => call('host_leaderboard'); primaryLabel = <>Scoreboard<ArrowRight size={20} /></>; }
  else if (phase === 'leaderboard') { primary = () => call('host_next'); primaryLabel = last ? <>Final results<Trophy size={18} /></> : <>Next question<ArrowRight size={20} /></>; }
  primaryRef.current = phase === 'lobby' && !players.length ? null : primary;

  return (
    <div className={`stage host phase-${phase}`} style={{ '--g1': g1, '--g2': g2, '--mc': m.color }}>
      <header className="hostbar">
        <div className="row"><Logo size={34} /><b className="wordmark hide-sm">Rosett</b><ModeBadge mode={live.mode} /></div>
        <div className="row">
          {phase !== 'lobby' && phase !== 'ended' && <span className="pill">PIN <b>{game.pin}</b></span>}
          {phase !== 'lobby' && phase !== 'ended' && <span className="pill">{live.q_index + 1} / {live.q_count}</span>}
          <span className="pill"><Users size={16} />{players.length}</span>
          <MuteButton />
          {phase !== 'ended' && <button className="iconbtn" title="End game" aria-label="End game" onClick={() => confirm('End the game for everyone now?') && call('host_end')}><X size={20} /></button>}
        </div>
      </header>

      {phase === 'lobby' && <Lobby game={game} live={live} players={players} qr={qr} onKick={(p) => confirm(`Remove ${p.nickname} from the game?`) && call('host_kick', { p_player: p.id })} onLock={() => call('host_lock', { p_locked: !live.locked })} />}

      {phase === 'question' && q && (startsIn > 0 ? (
        <div className="getready">
          <span className="qnum">Question {live.q_index + 1} of {live.q_count}</span>
          {q.points === 'double' && <span className="double">Double points</span>}
          <h1 className="qtext big">{q.q}</h1>
          <div className="readbar"><i style={{ animationDuration: `${Math.max(0.2, startsIn)}s` }} key={live.q_index} /></div>
        </div>
      ) : (
        <div className="qscreen">
          <h1 className="qtext">{q.q}</h1>
          <div className="qmid">
            <TimerRing left={left} total={q.time} size={132} />
            <div className="answered"><b>{answered}</b><span>answer{answered === 1 ? '' : 's'}</span></div>
          </div>
          {q.type === 'type' ? <div className="typehint"><Keyboard size={30} />Type your answer on your device</div> : (
            <div className={`tiles show ${q.options.length === 2 ? 'two' : ''}`}>
              {q.options.map((o, k) => <div key={k} className="tile" style={{ ...tileStyle(k), animationDelay: `${k * 70}ms` }}><Shape i={k} size={40} /><span>{o}</span></div>)}
            </div>)}
        </div>
      ))}

      {phase === 'reveal' && q && <Reveal live={live} q={q} players={players} />}

      {phase === 'leaderboard' && <div className="lbscreen">
        <h1>{live.mode === 'rocket' ? 'The race' : live.mode === 'teams' ? 'Team standings' : live.mode === 'survival' ? 'Still standing' : 'Scoreboard'}</h1>
        <Leaderboard players={players} mode={live.mode} settings={live.settings} limit={live.mode === 'survival' ? 8 : 5} qIndex={live.q_index} animate />
        {live.mode === 'survival' && <p className="lbnote">{active.length} still in · {players.length - active.length} out</p>}
      </div>}

      {phase === 'ended' && <Ended live={live} players={players} game={game} gameId={gameId} />}

      {primary && <div className="hostnext"><button className="btn primary big" disabled={busy || (phase === 'lobby' && !players.length)} onClick={primary}>{phase === 'lobby' && !players.length ? 'Waiting for players' : primaryLabel}</button><span className="tiny">or press Space</span></div>}
    </div>
  );
}

function Lobby({ game, live, players, qr, onKick, onLock }) {
  const site = (window.location.host + window.location.pathname).replace(/\/$/, '');
  return (
    <div className="lobby">
      <div className="joinbox">
        <div className="joinsteps">
          <div><span>Join at</span><b className="site">{site}</b></div>
          <div className="pinbox"><span>Game PIN</span><b className="bigpin">{game.pin.slice(0, 3)} {game.pin.slice(3)}</b></div>
        </div>
        {qr && <img className="qr" src={qr} alt={`QR code to join game ${game.pin}`} />}
      </div>
      <div className="lobby-mid">
        <div className="lobby-title"><span className="qi"><QuizIcon k={live.emoji} size={22} /></span><h2>{live.title}</h2></div>
        <div className="row center">
          <span className="count"><Users size={22} /><b>{players.length}</b> player{players.length === 1 ? '' : 's'}</span>
          <button className={`btn sm ${live.locked ? 'danger' : 'glass'}`} onClick={onLock}>{live.locked ? <><Lock size={15} />Locked</> : <><LockOpen size={15} />Open</>}</button>
        </div>
      </div>
      {live.mode === 'teams' ? (
        <div className="teamlobby">{Array.from({ length: live.settings.teams }, (_, t) => (
          <div key={t} className="tcol" style={{ '--tc': TEAMS[t].color }}><h3>{TEAMS[t].name} team</h3>
            <div className="bubbles">{players.filter((p) => p.team === t).map((p) => <Bubble key={p.id} p={p} onKick={onKick} />)}</div></div>))}
        </div>
      ) : (
        <div className="bubbles">{players.length ? players.map((p) => <Bubble key={p.id} p={p} onKick={onKick} />)
          : <div className="waiting">Waiting for players to join<span className="dots"><i /><i /><i /></span></div>}</div>
      )}
    </div>
  );
}
const Bubble = ({ p, onKick }) => <button className="bubble" onClick={() => onKick(p)} title={`Remove ${p.nickname}`}><Avatar k={p.avatar} name={p.nickname} size={84} /><span>{p.nickname}</span></button>;

function Reveal({ live, q, players }) {
  const r = live.reveal || {};
  const counts = r.counts || [];
  const max = Math.max(1, ...counts);
  const pct = r.answered ? Math.round((r.right / r.answered) * 100) : 0;
  const events = players.filter((p) => p.last_event && p.last_q === live.q_index && ['gold', 'double', 'triple', 'steal', 'swap', 'lose', 'gift', 'nothing'].includes(p.last_event.kind)).slice(-6);
  const knocked = players.filter((p) => p.eliminated && p.last_q === live.q_index && p.last_correct === false);
  const fastest = players.filter((p) => p.last_q === live.q_index && p.last_correct).sort((a, b) => b.last_points - a.last_points)[0];
  return (
    <div className="reveal">
      <h1 className="qtext small">{q.q}</h1>
      {q.type === 'type' ? (
        <div className="typed">
          <div className="accepted"><Glyph n="check" size={30} />{(r.accept || []).join('  ·  ')}</div>
          <div className="typedlist">{(r.top_typed || []).map((t) => <span key={t.t} className={t.ok ? 'ok' : 'no'}>{t.t || '(blank)'} <b>×{t.n}</b></span>)}</div>
        </div>
      ) : (
        <div className="bars">{q.options.map((o, k) => {
          const ok = (r.correct || []).includes(k);
          return <div key={k} className={`barcol ${ok ? 'ok' : 'dim'}`} style={tileStyle(k)}>
            <b>{counts[k] || 0}</b><div className="bar" style={{ height: `${8 + ((counts[k] || 0) / max) * 160}px` }} />
            <div className="tile mini"><Shape i={k} size={22} /><span>{o}</span>{ok && <span className="okmark"><Glyph n="check" size={20} /></span>}</div></div>;
        })}</div>
      )}
      <div className="row center wrapr">
        <p className="accuracy"><b>{pct}%</b> answered correctly</p>
        {fastest && live.mode !== 'rocket' && <p className="accuracy"><Avatar k={fastest.avatar} name={fastest.nickname} size={30} /><span>Fastest: <b>{fastest.nickname}</b></span></p>}
      </div>
      {live.mode === 'gold' && <div className="feed">{events.length ? events.map((p) => <span key={p.id}><Avatar k={p.avatar} name={p.nickname} size={26} /><b>{p.nickname}</b> {describe(p.last_event)}</span>) : <span><Coins size={18} />Correct players are opening chests…</span>}</div>}
      {live.mode === 'rocket' && <RocketTrack players={players} goal={live.settings.goal} limit={6} />}
      {live.mode === 'teams' && <TeamBars players={players} n={live.settings.teams} />}
      {live.mode === 'survival' && knocked.length > 0 && <div className="feed bad"><span><HeartCrack size={18} />Out: {knocked.map((p) => p.nickname).join(', ')}</span></div>}
    </div>
  );
}

export const CHEST = { gold: Coins, double: TrendingUp, triple: TrendingUp, steal: HandCoins, swap: ArrowLeftRight, lose: TrendingDown, gift: Gift, nothing: Ban };
export function describe(ev) {
  if (!ev) return '';
  const a = fmt(Math.abs(ev.amount || 0));
  return {
    gold: `found ${a} gold`, double: `doubled their gold (+${a})`, triple: `tripled their gold (+${a})`,
    steal: `stole ${a} gold from ${ev.other}`, swap: `swapped gold with ${ev.other}`, lose: `lost ${a} gold`,
    gift: `gave ${a} gold to ${ev.other}`, nothing: 'found an empty chest', robbed: `lost ${a} gold to ${ev.by}`,
    swapped: `had their gold swapped by ${ev.by}`, gifted: `received ${a} gold from ${ev.by}`,
  }[ev.kind] || '';
}

function Ended({ live, players, game, gameId }) {
  const { notify } = useApp();
  const [stats, setStats] = useState(null);
  const [stage, setStage] = useState(0);
  useEffect(() => {
    supabase.from('game_answers').select('q_index,correct').eq('game_id', gameId).limit(20000).then(({ data }) => {
      setStats(Array.from({ length: live.q_count }, (_, i) => { const a = (data || []).filter((x) => x.q_index === i); return { n: a.length, ok: a.filter((x) => x.correct).length }; }));
    });
    // suspense: third, then second, then a drumroll for the winner
    const t = [setTimeout(() => { setStage(1); sfx.lock(); }, 900), setTimeout(() => { setStage(2); sfx.lock(); }, 2300), setTimeout(() => drumroll(1.6), 2900),
      setTimeout(() => { setStage(3); sfx.fanfare(); confetti(); }, 4600)];
    return () => t.forEach(clearTimeout);
  }, [gameId]); // eslint-disable-line
  const total = (stats || []).reduce((s, x) => ({ n: s.n + x.n, ok: s.ok + x.ok }), { n: 0, ok: 0 });
  const r = ranked(players, live.mode);
  async function again() {
    try { const g = await rpc('host_game', { p_quiz: game.quiz_id, p_mode: live.mode, p_settings: live.settings }); go(`live/${g.id}`); } catch (e) { notify(e.message, true); }
  }
  const winner = /^Team \d$/.test(live.winner || '') ? `${TEAMS[+live.winner.slice(5) - 1]?.name} team` : live.winner;
  return (
    <div className="ended">
      <h1 className={`winner ${stage >= 3 ? 'in' : ''}`}>{stage >= 3 ? (winner ? `${winner} wins` : 'Game over') : 'And the winner is…'}</h1>
      <Podium players={players} mode={live.mode} settings={live.settings} stage={stage} />
      {stage >= 3 && <>
        <div className="endgrid">
          <div className="panel"><h3>Final standings</h3>
            <ol className="board compact">{r.slice(0, 10).map((p, i) => <li key={p.id}><span className="rank">{i + 1}</span><Avatar k={p.avatar} name={p.nickname} size={30} /><span className="nick">{p.nickname}</span>
              {live.mode === 'survival' && <Hearts n={p.lives} max={live.settings.lives} size={15} />}<span className="pts">{live.mode === 'rocket' ? `${p.progress} boosts` : fmt(p.score)}</span></li>)}</ol></div>
          <div className="panel"><h3>How the room did</h3>
            <p className="big-acc">{total.n ? Math.round((total.ok / total.n) * 100) : 0}%<small>correct overall</small></p>
            <div className="qstats">{(stats || []).map((s, i) => { const p = s.n ? Math.round((s.ok / s.n) * 100) : 0; return <div key={i} title={`Question ${i + 1}: ${p}% correct`}><i style={{ height: `${Math.max(4, p)}%`, background: p >= 70 ? '#3DD68C' : p >= 40 ? '#FFC83D' : '#FF6B4A' }} /><small>{i + 1}</small></div>; })}</div>
            <p className="tiny">Questions under 40% are worth reviewing together.</p></div>
        </div>
        <div className="row center"><button className="btn primary big" onClick={again}><RotateCcw size={18} />Play again</button><a className="btn big glass" href="#/library">Back to my quizzes</a></div>
      </>}
    </div>
  );
}
