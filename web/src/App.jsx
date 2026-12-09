import { useEffect, useState, useCallback } from 'react';
import { auth, api, nice, listRows, Query, ago, toUser, QUIZ_URL } from './lib.js';
import { AppCtx, useApp, useRoute, go, Icon, Logo, Badges, Loader } from './ui.jsx';
import Auth from './pages/Auth.jsx';
import Home from './pages/Home.jsx';
import { Discover, ResourceView, BookView, ProfileView } from './pages/Discover.jsx';
import { Studio, Editor, BookEditor, SetEditor, StudySet } from './pages/Studio.jsx';
import Settings from './pages/Settings.jsx';

const TABS = [['home', 'Home', 'home'], ['discover', 'Discover', 'compass'], ['studio', 'My Resources', 'layers'], ['settings', 'Settings', 'gear']];

export default function App() {
  const [state, setState] = useState({ phase: 'loading' });
  const [toast, setToast] = useState(null);
  const [support, setSupport] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const route = useRoute();
  const params = new URLSearchParams(window.location.search);

  const notify = useCallback((msg, bad) => { setToast({ msg, bad }); clearTimeout(window.__t); window.__t = setTimeout(() => setToast(null), 3200); }, []);

  const load = useCallback(async () => {
    try {
      const { data: { session } } = await auth.getSession();
      if (!session) { setState({ phase: 'out' }); return; }
      // 2-step sign-in: a password alone is not enough when an authenticator is set up
      const { data: aal } = await auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') { setState({ phase: 'out', mfa: true }); return; }
      const { data: { user: u }, error } = await auth.getUser();
      if (error || !u) { await auth.signOut({ scope: 'local' }).catch(() => {}); setState({ phase: 'out' }); return; }
      const { profile, standing } = await api('me');
      setState({ phase: 'in', user: toUser(u), profile, standing });
    } catch (e) {
      if (/suspended|banned/i.test(e?.message || '')) { await auth.signOut({ scope: 'local' }).catch(() => {}); setState({ phase: 'out', notice: 'This account is suspended. Contact Rosett Support if you think this is a mistake.' }); }
      else setState({ phase: 'error', error: nice(e) });
    }
  }, []);

  useEffect(() => {
    (async () => {
      // Links from emails and Google come back here; supabase-js finishes the sign-in from the URL.
      const err = params.get('error_description') || new URLSearchParams(window.location.hash.slice(1)).get('error_description');
      const mode = params.get('mode');
      await auth.getSession().catch(() => {}); // supabase-js reads the sign-in code from the URL first
      if (err) { window.history.replaceState(null, '', '/#/home'); setState({ phase: 'out', notice: /provider is not enabled/i.test(err) ? 'Google sign-in isn’t switched on yet.' : err }); return; }
      if (mode === 'reset') { window.history.replaceState(null, '', '/'); setState({ phase: 'out', reset: true }); return; }
      if (mode === 'verify') { window.history.replaceState(null, '', '/#/settings/security'); notifyLater('Email verified ✓'); }
      else if (params.get('code')) window.history.replaceState(null, '', '/#/home');
      load();
    })();
    const { data: sub } = auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setState({ phase: 'out', reset: true });
      if (event === 'SIGNED_OUT') setState({ phase: 'out' });
    });
    const sc = () => setScrolled(window.scrollY > 8); window.addEventListener('scroll', sc);
    return () => { window.removeEventListener('scroll', sc); sub.subscription.unsubscribe(); };
  }, []); // eslint-disable-line
  function notifyLater(m) { setTimeout(() => notify(m), 600); }

  if (state.phase === 'loading') return <Loader full />;
  if (state.phase === 'error') return <div className="center" style={{ minHeight: '100vh' }}><div className="sheet" style={{ maxWidth: 420 }}><Logo size={48} /><h2 style={{ margin: '12px 0 6px' }}>Rosett can’t connect right now</h2><p className="muted">{state.error}</p><button className="btn primary" onClick={load}>Try again</button></div></div>;
  if (state.phase === 'out') return <Auth onDone={load} mfa={state.mfa} initialMode={state.reset ? 'reset' : 'signin'} urlParams={params} notice={state.notice} />;

  const ctx = {
    ...state, notify, refresh: load,
    isOwner: !!state.standing?.owner,
    setProfile: (profile) => setState((s) => ({ ...s, profile })),
    openSupport: () => setSupport(true),
  };
  const [tab, a, b] = route;
  const active = ['r', 'b', 'u'].includes(tab) ? 'discover' : ['edit', 'book', 'set', 'study'].includes(tab) ? 'studio' : tab;

  let page;
  switch (tab) {
    case 'discover': page = <Discover />; break;
    case 'r': page = <ResourceView id={a} />; break;
    case 'b': page = <BookView id={a} />; break;
    case 'u': page = <ProfileView id={a} />; break;
    case 'studio': page = <Studio tab={a} />; break;
    case 'edit': page = <Editor id={a === 'new' ? null : a} preset={b} />; break;
    case 'book': page = <BookEditor id={a === 'new' ? null : a} />; break;
    case 'set': page = <SetEditor id={a === 'new' ? null : a} />; break;
    case 'study': page = <StudySet id={a} mode={b} />; break;
    case 'settings': page = <Settings tab={a} />; break;
    default: page = <Home />;
  }

  const today = new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <AppCtx.Provider value={ctx}>
      <div className="desk">
        <div className="book">
          <div className="rings" aria-hidden="true" />
          <div className="page">
            <header className="pagehead">
              <a href="#/home" className="brandmark" aria-label="Rosett home"><Logo size={30} /><span className="hide-sm">Rosett</span></a>
              <a className="fill namefill" href={`#/u/${state.user.$id}`} style={{ textDecoration: 'none' }}>Name <span className="v">{state.profile?.name?.split(' ')[0]}</span><Badges s={state.standing} /></a>
              <form className="fill topic" onSubmit={(e) => { e.preventDefault(); const q = new FormData(e.target).get('q'); go(`discover?q=${encodeURIComponent(q)}`); window.dispatchEvent(new CustomEvent('ck-search', { detail: q })); }}>
                <label htmlFor="topic">Topic</label><input id="topic" name="q" className="v" placeholder="search a topic…" autoComplete="off" />
              </form>
              <span className="fill datefill">Date <span className="v">{today}</span></span>
              <span className="grow" />
              <a className="btn sm" href={QUIZ_URL} target="_blank" rel="noopener" title="Live quiz games"><Icon n="bolt" />Rosett Quizzing</a>
              <button className="btn sm primary" onClick={() => go('edit/new')}><Icon n="plus" />New page</button>
            </header>
            <div className="pagebody" key={route.join('/')}>{page}</div>
          </div>
          <nav className="edgetabs" aria-label="Sections">
            {TABS.map(([k, label]) => <button key={k} className={`edgetab ${active === k ? 'on' : ''}`} aria-current={active === k ? 'page' : undefined} onClick={() => go(k)}>{label === 'My Resources' ? 'My stuff' : label}</button>)}
          </nav>
        </div>
      </div>
      {!support && <button className="stickynote" onClick={() => setSupport(true)}><b>Stuck?</b>Write to Rosett Support. A real person answers.</button>}
      {support && <Support onClose={() => setSupport(false)} />}
      {toast && <div className={`toast ${toast.bad ? 'bad' : ''}`} role="status">{toast.msg}</div>}
    </AppCtx.Provider>
  );
}

function Support({ onClose }) {
  const { user } = useApp();
  const [tickets, setTickets] = useState(null);
  const [f, setF] = useState({ kind: 'help', subject: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);
  const loadT = () => listRows('tickets', [Query.equal('userId', user.$id), Query.orderDesc('$createdAt'), Query.limit(30)]).then(setTickets).catch(() => setTickets([]));
  useEffect(() => { loadT(); }, []);
  async function send(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api('ticket', f); setF({ kind: 'help', subject: '', message: '' }); setSent(true); loadT(); } catch (e2) { setErr(nice(e2)); }
    setBusy(false);
  }
  return (
    <>
      <div className="overlay" onClick={onClose} style={{ background: 'rgba(17,26,63,.35)' }} />
      <div className="drawer">
        <div className="dh"><div><b>Rosett Support</b><div className="hand" style={{ fontSize: 17 }}>a real person reads this — usually within a day</div></div><button className="iconbtn" style={{ marginLeft: 'auto' }} onClick={onClose} aria-label="Close"><Icon n="x" /></button></div>
        <div className="db">
          <form onSubmit={send}>
            {err && <div className="err">{err}</div>}
            {sent && <div className="ok">Message sent — you’ll see our reply right here.</div>}
            <div className="field"><label>What do you need?</label>
              <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
                <option value="help">General help</option><option value="verification">Apply for Teacher Verified (blue check)</option><option value="goplus">Ask about Rosett Go+</option><option value="report">Report a resource or user</option><option value="bug">Report a bug</option>
              </select></div>
            <div className="field"><label>Subject</label><input className="input" maxLength={160} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} placeholder="Short summary" /></div>
            <div className="field"><label>Message</label><textarea className="input" required maxLength={4000} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder={f.kind === 'verification' ? 'Tell us what you teach, where, and link to any proof (school page, certificate). Detailed, high-quality resources get verified fastest.' : 'Tell us what’s going on…'} /></div>
            <button className="btn primary block" disabled={busy}>{busy ? 'Sending…' : 'Send message'}</button>
          </form>
          <div className="sectionhead" style={{ marginTop: 26 }}><h3>Your conversations</h3></div>
          {!tickets ? <div className="spinner" /> : !tickets.length ? <p className="small muted">No messages yet.</p> : tickets.map((t) => (
            <div key={t.$id} className="col" style={{ gap: 8, marginBottom: 18 }}>
              <div className="row between small"><b>{t.subject}</b><span className={`tag ${t.status === 'open' ? 'gold' : 'green'}`}>{t.status}</span></div>
              <div className="msg me">{t.message}</div>
              {t.reply && <div className="msg staff"><b className="small">Rosett Support</b><br />{t.reply}</div>}
              <span className="tiny muted">{ago(t.$createdAt)}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
