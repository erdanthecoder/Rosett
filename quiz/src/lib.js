import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

const env = import.meta.env;
// The publishable key is public by design: Row Level Security and server functions protect the data.
export const SUPABASE_URL = env.VITE_SUPABASE_URL || 'https://ofggquqmhaztwjicuhoy.supabase.co';
export const SUPABASE_KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_owYVyhLCw7lETLW-i8QXQw_vq6RFBvh';
export const RESOURCES_URL = env.VITE_RESOURCES_URL || 'http://localhost:5173';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'rosett-quizzing-auth' },
  realtime: { params: { eventsPerSecond: 20 } },
});
export const auth = supabase.auth;

export async function rpc(fn, args) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(nice(error));
  return data;
}

export function nice(e) {
  const m = e?.message || String(e || '');
  if (/Invalid (login )?credentials/i.test(m)) return 'Email or password is incorrect.';
  if (/Email not confirmed/i.test(m)) return 'Please confirm your email first. Check your inbox for the link.';
  if (/already (been )?registered/i.test(m)) return 'An account with this email already exists. Try signing in.';
  if (/rate limit|too many/i.test(m)) return 'Too many attempts. Wait a minute and try again.';
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Can’t reach Rosett. Check your connection.';
  if (/JWT|row-level security|permission denied/i.test(m)) return 'You’re not allowed to do that.';
  return m;
}

/* ---------- hash router ---------- */
export function useRoute() {
  const read = () => (window.location.hash.replace(/^#\/?/, '') || '').split('?')[0].split('/');
  const [r, setR] = useState(read);
  useEffect(() => { const f = () => { setR(read()); window.scrollTo({ top: 0 }); }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return r;
}
export const go = (p) => { window.location.hash = `/${p}`; };

/* ---------- game design ---------- */
export const MODES = {
  classic: {
    name: 'Blitz', tag: 'Speed and accuracy', icon: 'Zap', color: '#5B9BFF',
    blurb: 'The classic. Right answers score up to 1,000 points, faster answers score more, and streaks pay a bonus.',
    rules: ['Up to 1,000 points per question', 'Answer streaks add up to +500', 'Leaderboard after every question'],
  },
  gold: {
    name: 'Gold Rush', tag: 'Treasure and sabotage', icon: 'Coins', color: '#FFC83D',
    blurb: 'Every right answer opens a treasure chest. Find gold, multiply it, or steal it from someone ahead of you.',
    rules: ['Answer correctly to pick 1 of 3 chests', 'Chests can multiply, steal or swap gold', 'Most gold at the end wins'],
  },
  rocket: {
    name: 'Rocket Race', tag: 'First to the finish', icon: 'Rocket', color: '#3DD68C',
    blurb: 'Each right answer fires your booster, and fast answers fire it twice. First rocket over the line wins.',
    rules: ['Correct answer: +1 boost', 'Answer in the first 40% of the time: +2', 'First to the finish line wins'],
    setting: { key: 'goal', label: 'Finish line', unit: 'boosts', min: 3, max: 60 },
  },
  survival: {
    name: 'Survival', tag: 'Last one standing', icon: 'Heart', color: '#FF6B4A',
    blurb: 'Everyone starts with the same lives. A wrong answer costs one. The last player standing wins.',
    rules: ['Wrong or missed answer: lose a life', 'No lives left: you spectate', 'Last player standing wins'],
    setting: { key: 'lives', label: 'Lives', unit: 'each', min: 1, max: 5 },
  },
  teams: {
    name: 'Team Clash', tag: 'Teams go head to head', icon: 'Users', color: '#B18CFF',
    blurb: 'Players are split into balanced teams. Every point counts toward the team average.',
    rules: ['Teams are balanced automatically', 'Team score is the average of its players', 'Team standings after every question'],
    setting: { key: 'teams', label: 'Teams', unit: '', min: 2, max: 4 },
  },
};
export const TEAMS = [
  { name: 'Red', color: '#FF6B4A' },
  { name: 'Blue', color: '#5B9BFF' },
  { name: 'Green', color: '#3DD68C' },
  { name: 'Gold', color: '#FFC83D' },
];
// quiz themes: [main, deep]
export const THEMES = {
  grape: ['#6D4CFF', '#22175E'], ocean: ['#1E8BFF', '#0A2A5C'], sunset: ['#FF5A3C', '#5E1224'],
  forest: ['#1FB57A', '#0A3528'], candy: ['#FF4F9E', '#4F0F3A'], midnight: ['#4B5590', '#141530'],
};
export const THEME_NAMES = { grape: 'Indigo', ocean: 'Ocean', sunset: 'Crimson', forest: 'Forest', candy: 'Berry', midnight: 'Midnight' };
export const QUIZ_ICONS = ['bolt', 'brain', 'atom', 'globe', 'book', 'flask', 'palette', 'music', 'trophy', 'rocket', 'leaf', 'sigma', 'landmark', 'code', 'dna', 'language'];
export const AVATAR_KEYS = Array.from({ length: 12 }, (_, i) => `c${i}`);
export const TILE = [
  { color: '#FF6B4A', shape: 'circle' }, { color: '#5B9BFF', shape: 'triangle' },
  { color: '#FFC83D', shape: 'square' }, { color: '#3DD68C', shape: 'diamond' },
];

export function ranked(players, mode) {
  const p = [...players];
  if (mode === 'rocket') p.sort((a, b) => b.progress - a.progress || b.score - a.score);
  else if (mode === 'survival') p.sort((a, b) => a.eliminated - b.eliminated || b.lives - a.lives || b.score - a.score);
  else p.sort((a, b) => b.score - a.score || b.correct - a.correct);
  return p;
}
export function teamScores(players, n) {
  return Array.from({ length: n }, (_, t) => {
    const m = players.filter((p) => p.team === t);
    return { t, ...TEAMS[t], members: m.length, score: m.length ? Math.round(m.reduce((s, p) => s + p.score, 0) / m.length) : 0 };
  }).sort((a, b) => b.score - a.score);
}

/* ---------- live game subscription (realtime + safety polling) ---------- */
export function useGame(gameId) {
  const [live, setLive] = useState(null);
  const [players, setPlayers] = useState([]);
  const [offset, setOffset] = useState(0); // server clock - local clock
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (!gameId) return;
    let alive = true;
    const fetchAll = async () => {
      const t0 = Date.now();
      const [{ data: l }, { data: ps }] = await Promise.all([
        supabase.from('game_live').select('*').eq('id', gameId).maybeSingle(),
        supabase.from('game_players').select('*').eq('game_id', gameId).limit(400),
      ]);
      if (!alive) return;
      if (!l) { setMissing(true); return; }
      setLive((old) => (!old || new Date(l.updated_at) >= new Date(old.updated_at) ? l : old));
      if (ps) setPlayers(ps);
    };
    fetchAll();
    syncClock().then((o) => alive && setOffset(o));
    const ch = supabase.channel(`game-${gameId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_live', filter: `id=eq.${gameId}` }, (m) => {
        if (m.eventType === 'DELETE') { setMissing(true); return; }
        setLive(m.new);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_players', filter: `game_id=eq.${gameId}` }, (m) => {
        setPlayers((ps) => {
          if (m.eventType === 'DELETE') return ps.filter((p) => p.id !== m.old.id);
          const i = ps.findIndex((p) => p.id === m.new.id);
          if (i < 0) return [...ps, m.new];
          const n = ps.slice(); n[i] = m.new; return n;
        });
      })
      .subscribe();
    const poll = setInterval(fetchAll, 4000);
    const vis = () => document.visibilityState === 'visible' && fetchAll();
    document.addEventListener('visibilitychange', vis);
    return () => { alive = false; clearInterval(poll); supabase.removeChannel(ch); document.removeEventListener('visibilitychange', vis); };
  }, [gameId]);
  return { live, players, offset, missing, setLive };
}

/* server clock offset: a few round trips to server_now(), keep the fastest sample */
let clockOffset = null;
export async function syncClock() {
  if (clockOffset !== null) return clockOffset;
  let best = null;
  for (let i = 0; i < 4; i++) {
    const t0 = Date.now();
    const { data, error } = await supabase.rpc('server_now');
    const t1 = Date.now();
    if (error || !data) continue;
    if (!best || t1 - t0 < best.rtt) best = { rtt: t1 - t0, off: new Date(data) - (t0 + t1) / 2 };
  }
  clockOffset = best ? best.off : 0;
  setTimeout(() => { clockOffset = null; }, 5 * 60 * 1000); // re-sync occasionally
  return clockOffset;
}

export function useNow(ms = 100) {
  const [n, setN] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return n;
}

/* ---------- sound (synthesised, no files) ---------- */
let ctx = null;
let muted = localStorage.getItem('rq-muted') === '1';
export const isMuted = () => muted;
export const setMuted = (m) => { muted = m; localStorage.setItem('rq-muted', m ? '1' : '0'); };
function tone(freq, dur = 0.12, type = 'sine', vol = 0.12, when = 0) {
  if (muted) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch { /* audio not available */ }
}
export const sfx = {
  tick: () => tone(880, 0.05, 'square', 0.04),
  go: () => { tone(523, 0.1, 'triangle'); tone(784, 0.18, 'triangle', 0.12, 0.1); },
  join: () => { tone(660, 0.07, 'sine', 0.08); tone(990, 0.1, 'sine', 0.08, 0.06); },
  lock: () => tone(440, 0.08, 'triangle', 0.1),
  right: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.14, 'triangle', 0.12, i * 0.08)); },
  wrong: () => { tone(220, 0.22, 'sawtooth', 0.06); tone(165, 0.3, 'sawtooth', 0.06, 0.15); },
  chest: () => { [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.1, 'square', 0.05, i * 0.05)); },
  bad: () => { tone(300, 0.2, 'sawtooth', 0.06); tone(200, 0.35, 'sawtooth', 0.06, 0.18); },
  fanfare: () => { [523, 523, 523, 698, 880, 784, 880, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.13, i * 0.13)); },
};

/* ---------- background music (synthesised loops, follow the mute switch) ---------- */
const LOOPS = {
  // [bpm, bass notes, chord roots] — calm in the lobby, driving during questions
  lobby: { bpm: 104, bass: [110, 110, 146.8, 130.8], arp: [440, 554.4, 659.3, 554.4, 493.9, 587.3, 740, 587.3], vol: 0.035 },
  question: { bpm: 140, bass: [98, 98, 116.5, 87.3], arp: [392, 466.2, 587.3, 466.2, 392, 466.2, 587.3, 698.5], vol: 0.03 },
};
let loopTimer = null; let loopName = null; let step = 0;
export function music(name) {
  if (name === loopName) return;
  clearInterval(loopTimer); loopTimer = null; loopName = name; step = 0;
  if (!name) return;
  const L = LOOPS[name]; const eighth = 60 / L.bpm / 2;
  loopTimer = setInterval(() => {
    if (muted) return;
    const bar = Math.floor(step / 8) % 4;
    if (step % 4 === 0) tone(L.bass[bar], eighth * 3.2, 'triangle', L.vol * 2.2);
    tone(L.arp[step % 8] * (bar === 3 ? 1.122 : 1), eighth * 0.9, 'sine', L.vol);
    if (name === 'question' && step % 2 === 1) tone(4000, 0.02, 'square', L.vol * 0.25);
    step++;
  }, eighth * 1000);
}
export const drumroll = (sec = 1.4) => { for (let t = 0; t < sec; t += 0.045) tone(140 + Math.random() * 30, 0.04, 'square', 0.02 + (t / sec) * 0.04, t); };

/* ---------- confetti (final podium only) ---------- */
export function confetti(n = 140) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'confetti'; document.body.appendChild(box);
  const colors = ['#FF6B4A', '#5B9BFF', '#FFC83D', '#3DD68C', '#B18CFF', '#FFF8EC'];
  for (let i = 0; i < n; i++) {
    const b = document.createElement('i');
    b.style.cssText = `left:${Math.random() * 100}vw;background:${colors[i % colors.length]};animation-delay:${Math.random() * 0.5}s;animation-duration:${2.4 + Math.random() * 1.6}s;--x:${(Math.random() - 0.5) * 200}px;--r:${Math.random() * 720}deg;width:${6 + Math.random() * 6}px;height:${10 + Math.random() * 8}px`;
    box.appendChild(b);
  }
  setTimeout(() => box.remove(), 4600);
}

/* count a number up smoothly (scoreboards) */
export function useCountUp(target, ms = 900, from) {
  const [v, setV] = useState(from ?? target);
  useEffect(() => {
    const start = performance.now(); const a = from ?? v; let raf;
    const f = (t) => { const k = Math.min(1, (t - start) / ms); setV(Math.round(a + (target - a) * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }, [target]); // eslint-disable-line
  return v;
}

export const fmt = (n) => (n || 0).toLocaleString();
