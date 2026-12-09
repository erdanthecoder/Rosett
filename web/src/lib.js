import { createClient } from '@supabase/supabase-js';

const env = import.meta.env;
// The publishable key is meant to be public: Row Level Security protects the data.
export const SUPABASE_URL = env.VITE_SUPABASE_URL || 'https://ofggquqmhaztwjicuhoy.supabase.co';
export const SUPABASE_KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_owYVyhLCw7lETLW-i8QXQw_vq6RFBvh';
export const QUIZ_URL = env.VITE_QUIZ_URL || 'http://localhost:5174';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
export const auth = supabase.auth;

export const BUCKET = 'files';
export const SUBJECTS = ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'English', 'History', 'Geography', 'Computer Science', 'Economics', 'Business', 'Languages', 'Arts', 'Other'];
export const KINDS = { notes: 'Notes & methods', formulas: 'Formula sheet', presentation: 'Presentation', document: 'Document', quiz: 'Quiz pack', 'book-unit': 'Book unit' };
export const LEVELS = ['Primary', 'Middle school', 'High school', 'IGCSE / GCSE', 'A-Level / IB', 'University', 'Any level'];

/* ---------- rows: database snake_case <-> app camelCase ($id, $createdAt…) ---------- */
const SPECIAL = { $id: 'id', $createdAt: 'created_at', $updatedAt: 'updated_at' };
const col = (k) => SPECIAL[k] || k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const prop = (k) => ({ id: '$id', created_at: '$createdAt', updated_at: '$updatedAt' }[k] || k.replace(/_([a-z])/g, (_, c) => c.toUpperCase()));
export const fromDb = (r) => (r && typeof r === 'object' ? Object.fromEntries(Object.entries(r).map(([k, v]) => [prop(k), v])) : r);
const toDb = (d) => Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith('$') && k !== 'id').map(([k, v]) => [col(k), v]));

/* ---------- a tiny Query helper with the same shape the pages already use ---------- */
const clean = (v) => String(v).replace(/[,()%*\\"]/g, ' ').trim();
export const Query = {
  equal: (f, v) => ({ t: 'eq', f, v }),
  notEqual: (f, v) => ({ t: 'neq', f, v }),
  greaterThan: (f, v) => ({ t: 'gt', f, v }),
  orderDesc: (f) => ({ t: 'order', f, asc: false }),
  orderAsc: (f) => ({ t: 'order', f, asc: true }),
  limit: (n) => ({ t: 'limit', n }),
  search: (f, v) => ({ t: 'like', f, v }),
  contains: (f, v) => ({ t: 'like', f, v }),
  or: (list) => ({ t: 'or', list }),
  select: (cols) => ({ t: 'select', cols }),
};
function apply(q, list) {
  let lim = 25;
  for (const x of list) {
    if (x.t === 'eq') q = Array.isArray(x.v) ? q.in(col(x.f), x.v.length ? x.v : ['00000000-0000-0000-0000-000000000000']) : q.eq(col(x.f), x.v);
    else if (x.t === 'neq') q = q.neq(col(x.f), x.v);
    else if (x.t === 'gt') q = q.gt(col(x.f), x.v);
    else if (x.t === 'order') q = q.order(col(x.f), { ascending: x.asc, nullsFirst: false });
    else if (x.t === 'limit') lim = x.n;
    else if (x.t === 'like') q = q.ilike(col(x.f), `%${clean(x.v)}%`);
    else if (x.t === 'or') q = q.or(x.list.map((y) => `${col(y.f)}.ilike.%${clean(y.v)}%`).join(','));
  }
  return q.limit(lim);
}
const must = ({ data, error }) => { if (error) throw error; return data; };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const listRows = async (table, queries = []) => must(await apply(supabase.from(table).select('*'), queries)).map(fromDb);
export async function countRows(table, queries = []) {
  let q = supabase.from(table).select('id', { count: 'exact', head: true });
  for (const x of queries) if (x.t === 'eq') q = q.eq(col(x.f), x.v); else if (x.t === 'neq') q = q.neq(col(x.f), x.v);
  const { count, error } = await q; if (error) throw error; return count || 0;
}
export async function getRow(table, id) {
  if (!UUID.test(String(id))) throw Object.assign(new Error('Not found'), { code: 404 });
  const row = must(await supabase.from(table).select('*').eq('id', id).maybeSingle());
  if (!row) throw Object.assign(new Error('Not found'), { code: 404 });
  return fromDb(row);
}
export const createOwnRow = async (table, data, uid) => fromDb(must(await supabase.from(table).insert({ ...toDb(data), user_id: uid }).select().single()));
export const updateRow = async (table, id, data) => fromDb(must(await supabase.from(table).update(toDb(data)).eq('id', id).select().single()));
export const deleteRow = async (table, id) => must(await supabase.from(table).delete().eq('id', id));

// Secure server actions (publishing, reviews, badges, ratings, support…) — Postgres functions.
export async function api(action, data = {}) {
  const { data: out, error } = await supabase.rpc(`rs_${action.toLowerCase()}`, { p: data });
  if (error) throw new Error(error.message || 'Request failed');
  const res = { ...out };
  for (const k of ['row', 'profile', 'standing']) if (res[k]) res[k] = fromDb(res[k]);
  // clean up storage for deleted content (the database row is already gone)
  const paths = [...(Array.isArray(res.files) ? res.files.map((f) => f.id) : []), ...(res.cover ? [res.cover] : [])].filter(Boolean);
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths).catch(() => {});
  return res;
}

/* ---------- account ---------- */
export function toUser(u) {
  if (!u) return null;
  const meta = u.user_metadata || {};
  return {
    $id: u.id, email: u.email, name: meta.name || meta.full_name || '',
    prefs: meta.prefs || {}, emailVerification: !!u.email_confirmed_at,
    passwordUpdate: (u.identities || []).some((i) => i.provider === 'email'),
    providers: (u.identities || []).map((i) => i.provider),
  };
}
export const savePrefs = (prefs) => auth.updateUser({ data: { prefs } }).then(({ error }) => { if (error) throw error; });

/* ---------- files ---------- */
export const fileUrl = (id) => (id ? supabase.storage.from(BUCKET).getPublicUrl(id).data.publicUrl : '');
export const downloadUrl = (id, name) => (id ? supabase.storage.from(BUCKET).getPublicUrl(id, { download: name || true }).data.publicUrl : '');
const MIME = { pdf: 'application/pdf', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', key: 'application/vnd.apple.keynote', odp: 'application/vnd.oasis.opendocument.presentation', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', odt: 'application/vnd.oasis.opendocument.text', txt: 'text/plain', csv: 'text/csv', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', epub: 'application/epub+zip', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
export async function upload(file, uid) {
  if (file.size > 30 * 1024 * 1024) throw new Error(`${file.name} is larger than 30 MB.`);
  const ext = (file.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const mime = MIME[ext];
  if (!mime) throw new Error(`${file.name}: this file type isn’t allowed.`);
  const path = `${uid}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: mime, upsert: false, cacheControl: '31536000' });
  if (error) throw error;
  return { id: path, name: file.name.slice(0, 200), size: file.size, mime };
}

export const parse = (s, fb = []) => { if (s && typeof s === 'object') return s; try { return s ? JSON.parse(s) : fb; } catch { return fb; } };
export const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
export const fmtDate = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
export const ago = (d) => {
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return fmtDate(d);
};
export const nice = (e) => {
  const m = e?.message || String(e);
  if (/Rate limit/i.test(m)) return 'Too many attempts — wait a minute and try again.';
  if (/Invalid (login )?credentials/i.test(m)) return 'Email or password is incorrect.';
  if (/already (been )?registered|already exists/i.test(m) && /user/i.test(m)) return 'An account with this email already exists. Try signing in.';
  if (/Email not confirmed/i.test(m)) return 'Please confirm your email first — check your inbox for the link.';
  if (/duplicate key|profiles_username_key/i.test(m)) return 'That username is taken.';
  if (/JWT|row-level security/i.test(m)) return 'You’re not allowed to do that.';
  if (/Network|Failed to fetch/i.test(m)) return 'Can’t reach Rosett. Check your connection.';
  return m;
};

/* ---------- tiny, safe markdown (escapes all HTML first) ---------- */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (s) => esc(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/\*([^*]+)\*/g, '<em>$1</em>')
  .replace(/==([^=]+)==/g, '<mark>$1</mark>')
  .replace(/\^\{([^}]+)\}|\^(\w)/g, (_, a, b) => `<sup>${a || b}</sup>`)
  .replace(/_\{([^}]+)\}/g, '<sub>$1</sub>')
  .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
export function md(src = '') {
  const lines = src.replace(/\r/g, '').split('\n');
  let html = '', list = null, code = false, buf = [];
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const line of lines) {
    if (line.startsWith('```')) {
      if (code) { html += `<pre><code>${esc(buf.join('\n'))}</code></pre>`; buf = []; code = false; } else { close(); code = true; }
      continue;
    }
    if (code) { buf.push(line); continue; }
    let m;
    if ((m = line.match(/^(#{1,3})\s+(.*)/))) { close(); const n = m[1].length + 1; html += `<h${n}>${inline(m[2])}</h${n}>`; }
    else if ((m = line.match(/^\s*[-*]\s+(.*)/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = line.match(/^>\s?(.*)/))) { close(); html += `<blockquote>${inline(m[1])}</blockquote>`; }
    else if ((m = line.match(/^!(tip|key|warn)\s+(.*)/i))) { close(); html += `<div class="callout ${m[1].toLowerCase()}">${inline(m[2])}</div>`; }
    else if (/^---+$/.test(line.trim())) { close(); html += '<hr/>'; }
    else if (!line.trim()) { close(); }
    else { close(); html += `<p>${inline(line)}</p>`; }
  }
  close();
  if (code) html += `<pre><code>${esc(buf.join('\n'))}</code></pre>`;
  return html;
}
export const mdInline = inline;

/* ---------- Exam-aware spaced repetition (Leitner boxes 1–5) ---------- */
const GAPS = [0, 1, 2, 4, 8, 16]; // days for box 0..5
export function schedule(card, correct, examDate) {
  const box = correct ? Math.min(5, (card.box || 0) + 1) : 1;
  let gap = GAPS[box];
  if (examDate) {
    // Never schedule a card past the exam: squeeze intervals so everything is seen again before it.
    const left = Math.floor((new Date(examDate) - Date.now()) / 86400000);
    if (left >= 1) gap = Math.min(gap, Math.max(1, Math.floor(left / 2)));
  }
  const due = new Date(); due.setHours(4, 0, 0, 0); due.setDate(due.getDate() + gap);
  return { ...card, box, due: due.toISOString(), seen: (card.seen || 0) + 1 };
}
export const isDue = (c) => !c.due || new Date(c.due) <= new Date();
export const retention = (cards) => (cards.length ? Math.round((cards.reduce((s, c) => s + (c.box || 0), 0) / (cards.length * 5)) * 100) : 0);
export const daysUntil = (d) => (d ? Math.ceil((new Date(d) - Date.now()) / 86400000) : null);
