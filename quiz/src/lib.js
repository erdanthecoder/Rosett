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
  if (/Email not confirmed/i.test(m)) return 'Please confirm your email first — check your inbox.';
  if (/already (been )?registered/i.test(m)) return 'An account with this email already exists. Try signing in.';
  if (/rate limit|too many/i.test(m)) return 'Too many attempts — wait a minute and try again.';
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
    name: 'Blitz', tag: 'Classic speed quiz', emoji: '⚡', color: '#7C5CFF',
    blurb: 'Answer fast, keep your streak alive, climb the leaderboard. Pure speed and smarts.',
    rules: ['Faster correct answers earn up to 1,000 points', 'Streaks add up to +500 bonus', 'Leaderboard after every question'],
  },
  gold: {
    name: 'Gold Rush', tag: 'Treasure & sabotage', emoji: '💰', color: '#F5A524',
    blurb: 'Every right answer unlocks a treasure chest. Find gold, double it… or steal from your friends.',
    rules: ['Correct answer = pick 1 of 3 chests', 'Chests: gold, x2, x3, steal, swap, lose', 'Most gold at the end wins'],
  },
  rocket: {
    name: 'Rocket Race', tag: 'Race to the finish', emoji: '🚀', color: '#12B886',
    blurb: 'Each correct answer fires your booster. Answer in the first 40% of the timer for a double boost.',
    rules: ['Correct = +1 boost, super fast = +2', 'First rocket across the finish line wins', 'Ties broken by speed points'],
    setting: { key: 'goal', label: 'Finish line (boosts)', min: 3, max: 60 },
  },
  survival: {
    name: 'Survival', tag: 'Last one standing', emoji: '❤️', color: '#FF5470',
    blurb: 'Everyone starts with lives. Miss a question and lose a heart. Who will be the last one standing?',
    rules: ['Wrong or no answer = lose a life', 'Out of lives? You spectate', 'Last player alive wins'],
    setting: { key: 'lives', label: 'Lives each', min: 1, max: 5 },
  },
  teams: {
    name: 'Team Clash', tag: 'Teams battle it out', emoji: '🛡️', color: '#3D8BFF',
    blurb: 'Players are split into teams automatically. Every point counts toward your team’s average. Work together!',
    rules: ['Auto-balanced teams', 'Team score = average of its players', 'Tug-of-war bar after every question'],
    setting: { key: 'teams', label: 'Number of teams', min: 2, max: 4 },
  },
};
export const TEAMS = [
  { name: 'Red Foxes', color: '#FF5470', emoji: '🦊' },
  { name: 'Blue Sharks', color: '#3D8BFF', emoji: '🦈' },
  { name: 'Green Owls', color: '#12B886', emoji: '🦉' },
  { name: 'Gold Lions', color: '#F5A524', emoji: '🦁' },
];
export const THEMES = {
  grape: ['#5B2EFF', '#2A0F8F'], ocean: ['#0EA5E9', '#1E3A8A'], sunset: ['#FF6B6B', '#B4245D'],
  forest: ['#12B886', '#0B4F3C'], candy: ['#F472B6', '#7C3AED'], midnight: ['#334155', '#0B1020'],
};
export const AVATARS = ['🦊', '🐼', '🐸', '🐙', '🦄', '🐯', '🐧', '🦖', '🐝', '🐳', '🦉', '🐨', '👾', '🤖', '🐲', '🦩'];
export const EMOJIS = ['⚡', '🧠', '🔬', '🌍', '📚', '🧪', '🎨', '🎵', '⚽', '🚀', '🦕', '🔢', '🏛️', '💻', '🌱', '🍕'];
export const TILE = [
  { color: '#FF5470', shape: 'star' }, { color: '#3D8BFF', shape: 'moon' },
  { color: '#F5A524', shape: 'hex' }, { color: '#12B886', shape: 'clover' },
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

/* ---------- confetti ---------- */
export function confetti(n = 120) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'confetti'; document.body.appendChild(box);
  const colors = ['#FF5470', '#3D8BFF', '#F5A524', '#12B886', '#B794FF', '#fff'];
  for (let i = 0; i < n; i++) {
    const b = document.createElement('i');
    b.style.cssText = `left:${Math.random() * 100}vw;background:${colors[i % colors.length]};animation-delay:${Math.random() * 0.6}s;animation-duration:${2.2 + Math.random() * 1.8}s;--x:${(Math.random() - 0.5) * 240}px;--r:${Math.random() * 900}deg;width:${6 + Math.random() * 8}px;height:${8 + Math.random() * 12}px`;
    box.appendChild(b);
  }
  setTimeout(() => box.remove(), 4800);
}

export const fmt = (n) => (n || 0).toLocaleString();
