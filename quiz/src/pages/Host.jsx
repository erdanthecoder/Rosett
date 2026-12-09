import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { supabase, rpc, go, useGame, useNow, MODES, THEMES, TEAMS, sfx, confetti, ranked, fmt } from '../lib.js';
import { useApp, Shape, tileStyle, TimerRing, Leaderboard, Podium, ModeBadge, MuteButton, Spinner, Glyph, Hearts, RocketTrack, TeamBars, Logo } from '../ui.jsx';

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
      QRCode.toDataURL(`${window.location.origin + window.location.pathname.replace(/[^/]*$/, '')}#/join/${data.pin}`, { margin: 1, width: 320, color: { dark: '#1A1240', light: '#FFFFFF' } }).then(setQr);
    });
  }, [gameId]); // eslint-disable-line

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
  // sounds for phases
  const lastPhase = useRef('');
  useEffect(() => {
    const k = `${phase}-${live?.q_index}`;
    if (!live || lastPhase.current === k) return;
    lastPhase.current = k;
    if (phase === 'reveal') (live.reveal?.right ? sfx.right : sfx.wrong)();
    if (phase === 'ended') { sfx.fanfare(); confetti(180); }
  }, [phase, live?.q_index]); // eslint-disable-line
  const tickRef = useRef(-1);
  useEffect(() => {
    const s = Math.ceil(startsIn > 0 ? startsIn : left);
    if (phase === 'question' && s !== tickRef.current && s > 0 && (startsIn > 0 || s <= 5)) { tickRef.current = s; sfx.tick(); }
    if (phase === 'question' && startsIn <= 0 && startsIn > -0.15) sfx.go();
  });

  // keyboard: space / enter = next step
  useEffect(() => {
    const k = (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); primaryRef.current?.(); }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });

  if (missing) return <div className="screen center"><div className="emptybox"><h2>This game is gone</h2><a className="btn primary" href="#/library">Back to my quizzes</a></div></div>;
  if (!live || !game) return <div className="screen center"><Spinner /></div>;

  const [g1, g2] = THEMES[live.theme] || THEMES.grape;
  const m = MODES[live.mode];
  let primary = null; let primaryLabel = '';
  if (phase === 'lobby') { primary = () => call('host_next'); primaryLabel = `Start ${m.name} ▶`; }
  else if (phase === 'question') { primary = () => { revealing.current = live.q_index; call('host_reveal'); }; primaryLabel = 'Skip timer ⏭'; }
  else if (phase === 'reveal') { primary = () => call('host_leaderboard'); primaryLabel = 'Scoreboard ▶'; }
  else if (phase === 'leaderboard') { primary = () => call('host_next'); primaryLabel = live.q_index + 1 >= live.q_count ? 'Final results 🏆' : 'Next question ▶'; }
  primaryRef.current = phase === 'lobby' && !players.length ? null : primary;

  return (
    <div className={`stage host phase-${phase}`} style={{ '--g1': g1, '--g2': g2, '--mc': m.color }}>
      <header className="hostbar">
        <div className="row"><Logo size={30} /><b className="hide-sm">Rosett Quizzing</b><ModeBadge mode={live.mode} /></div>
        <div className="row">
          {phase !== 'lobby' && phase !== 'ended' && <span className="pill">PIN <b>{game.pin}</b></span>}
          {phase !== 'lobby' && phase !== 'ended' && <span className="pill">Q {live.q_index + 1}/{live.q_count}</span>}
          <span className="pill">👥 {players.length}</span>
          <MuteButton />
          {phase !== 'ended' && <button className="btn sm ghost light" onClick={() => confirm('End the game for everyone now?') && call('host_end')}>End</button>}
        </div>
      </header>

      {phase === 'lobby' && <Lobby game={game} live={live} players={players} qr={qr} onKick={(p) => confirm(`Remove ${p.nickname}?`) && call('host_kick', { p_player: p.id })} onLock={() => call('host_lock', { p_locked: !live.locked })} />}

      {phase === 'question' && q && (startsIn > 0 ? (
        <div className="getready">
          <span className="qnum">Question {live.q_index + 1} of {live.q_count}{q.points === 'double' ? ' · DOUBLE POINTS' : ''}</span>
          <h1 className="qtext pop">{q.q}</h1>
          <div className="bigcount" key={Math.ceil(startsIn)}>{Math.ceil(startsIn)}</div>
        </div>
      ) : (
        <div className="qscreen">
          <h1 className="qtext">{q.q}</h1>
          <div className="qmid">
            <TimerRing left={left} total={q.time} size={130} />
            <div className="answered"><b>{answered}</b><span>of {active.length} answered</span></div>
          </div>
          {q.type === 'type' ? <div className="typehint">⌨ Type your answer on your device</div> : (
            <div className={`tiles show ${q.options.length === 2 ? 'two' : ''}`}>
              {q.options.map((o, k) => <div key={k} className="tile" style={{ ...tileStyle(k), animationDelay: `${k * 80}ms` }}><Shape i={k} size={36} /><span>{o}</span></div>)}
            </div>)}
        </div>
      ))}

      {phase === 'reveal' && q && <Reveal live={live} q={q} players={players} />}

      {phase === 'leaderboard' && <div className="lbscreen">
        <h1>{live.mode === 'rocket' ? 'The race so far' : live.mode === 'teams' ? 'Team standings' : live.mode === 'survival' ? 'Still standing' : 'Leaderboard'}</h1>
        <Leaderboard players={players} mode={live.mode} settings={live.settings} limit={live.mode === 'survival' ? 10 : 5} />
        {live.mode === 'survival' && <p className="lbnote">{active.length} still in · {players.length - active.length} knocked out</p>}
      </div>}

      {phase === 'ended' && <Ended live={live} players={players} game={game} gameId={gameId} />}

      {primary && <div className="hostnext"><button className="btn primary big glow" disabled={busy || (phase === 'lobby' && !players.length)} onClick={primary}>{phase === 'lobby' && !players.length ? 'Waiting for players…' : primaryLabel}</button><span className="tiny">or press Space</span></div>}
    </div>
  );
}

function Lobby({ game, live, players, qr, onKick, onLock }) {
  const site = (window.location.host + window.location.pathname).replace(/\/$/, '');
  const m = MODES[live.mode];
  return (
    <div className="lobby">
      <div className="joinbox">
        <div className="joinsteps">
          <div><span>Go to</span><b>{site}</b></div>
          <div><span>Game PIN</span><b className="bigpin">{game.pin.slice(0, 3)} {game.pin.slice(3)}</b></div>
        </div>
        {qr && <img className="qr" src={qr} alt={`QR code to join game ${game.pin}`} />}
      </div>
      <div className="lobby-mid">
        <h2>{live.emoji} {live.title}</h2>
        <p>{m.emoji} <b>{m.name}</b> — {m.blurb}</p>
        <button className={`btn sm ${live.locked ? 'danger' : 'ghost light'}`} onClick={onLock}>{live.locked ? '🔒 Locked — tap to open' : '🔓 Open — tap to lock'}</button>
      </div>
      {live.mode === 'teams' ? (
        <div className="teamlobby">{Array.from({ length: live.settings.teams }, (_, t) => (
          <div key={t} className="tcol" style={{ '--tc': TEAMS[t].color }}><h3>{TEAMS[t].emoji} {TEAMS[t].name}</h3>
            <div className="bubbles">{players.filter((p) => p.team === t).map((p) => <button key={p.id} className="bubble" onClick={() => onKick(p)} title="Click to remove">{p.avatar} {p.nickname}</button>)}</div></div>))}
        </div>
      ) : (
        <div className="bubbles">{players.length ? players.map((p) => <button key={p.id} className="bubble" onClick={() => onKick(p)} title="Click to remove">{p.avatar} {p.nickname}</button>)
          : <div className="waiting"><span className="dots"><i /><i /><i /></span>Waiting for players to join</div>}</div>
      )}
    </div>
  );
}

function Reveal({ live, q, players }) {
  const r = live.reveal || {};
  const counts = r.counts || [];
  const max = Math.max(1, ...counts);
  const pct = r.answered ? Math.round((r.right / r.answered) * 100) : 0;
  const events = players.filter((p) => p.last_event && p.last_q === live.q_index).slice(-6);
  const knocked = players.filter((p) => p.eliminated && p.last_q === live.q_index && p.last_correct === false);
  return (
    <div className="reveal">
      <h1 className="qtext small">{q.q}</h1>
      {q.type === 'type' ? (
        <div className="typed">
          <div className="accepted">✅ {(r.accept || []).join('  ·  ')}</div>
          <div className="typedlist">{(r.top_typed || []).map((t) => <span key={t.t} className={t.ok ? 'ok' : 'no'}>{t.t || '—'} <b>×{t.n}</b></span>)}</div>
        </div>
      ) : (
        <div className="bars">{q.options.map((o, k) => {
          const ok = (r.correct || []).includes(k);
          return <div key={k} className={`barcol ${ok ? 'ok' : 'dim'}`} style={tileStyle(k)}>
            <b>{counts[k] || 0}</b><div className="bar" style={{ height: `${10 + ((counts[k] || 0) / max) * 150}px` }} />
            <div className="tile mini"><Shape i={k} size={22} /><span>{o}</span>{ok && <Glyph n="check" size={22} />}</div></div>;
        })}</div>
      )}
      <p className="accuracy">{r.right || 0} of {r.answered || 0} got it right · {pct}%</p>
      {live.mode === 'gold' && <div className="feed">{events.length ? events.map((p) => <span key={p.id}>{p.avatar} {p.nickname} {describe(p.last_event)}</span>) : <span>💰 Correct players are opening treasure chests…</span>}</div>}
      {live.mode === 'rocket' && <RocketTrack players={players} goal={live.settings.goal} limit={6} />}
      {live.mode === 'teams' && <TeamBars players={players} n={live.settings.teams} />}
      {live.mode === 'survival' && knocked.length > 0 && <div className="feed bad">💥 Knocked out: {knocked.map((p) => `${p.avatar} ${p.nickname}`).join(', ')}</div>}
    </div>
  );
}

export function describe(ev) {
  if (!ev) return '';
  const a = fmt(Math.abs(ev.amount || 0));
  return {
    gold: `found 💰 ${a}`, double: `doubled the gold (+${a})! ✨`, triple: `tripled the gold (+${a})!! 🤯`,
    steal: `stole 💰 ${a} from ${ev.other} 🦹`, swap: `swapped gold with ${ev.other} 🔄`, lose: `lost 💰 ${a} 💸`,
    gift: `gave 💰 ${a} to ${ev.other} 🎁`, nothing: 'found… nothing 🕸️', robbed: `was robbed of 💰 ${a} by ${ev.by}`,
    swapped: `got swapped by ${ev.by}`, gifted: `got a gift of 💰 ${a} from ${ev.by}`,
  }[ev.kind] || '';
}

function Ended({ live, players, game, gameId }) {
  const { notify } = useApp();
  const [stats, setStats] = useState(null);
  useEffect(() => {
    supabase.from('game_answers').select('q_index,correct').eq('game_id', gameId).limit(20000).then(({ data }) => {
      const per = Array.from({ length: live.q_count }, (_, i) => { const a = (data || []).filter((x) => x.q_index === i); return { n: a.length, ok: a.filter((x) => x.correct).length }; });
      setStats(per);
    });
  }, [gameId]); // eslint-disable-line
  const total = (stats || []).reduce((s, x) => ({ n: s.n + x.n, ok: s.ok + x.ok }), { n: 0, ok: 0 });
  const r = ranked(players, live.mode);
  async function again() {
    try { const g = await rpc('host_game', { p_quiz: game.quiz_id, p_mode: live.mode, p_settings: live.settings }); go(`live/${g.id}`); } catch (e) { notify(e.message, true); }
  }
  return (
    <div className="ended">
      <h1 className="winner">{live.winner ? <>🏆 {/^Team \d$/.test(live.winner) ? (TEAMS[+live.winner.slice(5) - 1]?.name || live.winner) : live.winner} wins!</> : 'Game over'}</h1>
      <Podium players={players} mode={live.mode} settings={live.settings} />
      <div className="endgrid">
        <div className="panel"><h3>Final standings</h3>
          <ol className="board compact">{r.slice(0, 12).map((p, i) => <li key={p.id}><span className="rank">{i + 1}</span><span className="av">{p.avatar}</span><span className="nick">{p.nickname}</span>
            {live.mode === 'survival' && <Hearts n={p.lives} max={live.settings.lives} />}<span className="pts">{live.mode === 'rocket' ? `${p.progress} 🚀` : fmt(p.score)}</span></li>)}</ol></div>
        <div className="panel"><h3>How the room did</h3>
          <p className="big-acc">{total.n ? Math.round((total.ok / total.n) * 100) : 0}% <small>correct overall</small></p>
          <div className="qstats">{(stats || []).map((s, i) => { const p = s.n ? Math.round((s.ok / s.n) * 100) : 0; return <div key={i} title={`Q${i + 1}: ${p}%`}><i style={{ height: `${Math.max(4, p)}%`, background: p >= 70 ? '#12B886' : p >= 40 ? '#F5A524' : '#FF5470' }} /><small>{i + 1}</small></div>; })}</div>
          <p className="tiny">Questions under 40% are worth going over again together.</p></div>
      </div>
      <div className="row center"><button className="btn primary big" onClick={again}>Play again ↻</button><a className="btn big ghost light" href="#/library">Back to my quizzes</a></div>
    </div>
  );
}
