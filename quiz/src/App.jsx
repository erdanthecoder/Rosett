import { useCallback, useEffect, useState } from 'react';
import { auth, useRoute, go } from './lib.js';
import { Ctx, Spinner } from './ui.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Library from './pages/Library.jsx';
import Editor from './pages/Editor.jsx';
import HostSetup from './pages/HostSetup.jsx';
import Host from './pages/Host.jsx';
import Play from './pages/Play.jsx';

export default function App() {
  const route = useRoute();
  const [user, setUser] = useState(undefined);
  const [needMfa, setNeedMfa] = useState(false);
  const [toast, setToast] = useState(null);
  const notify = useCallback((msg, bad) => { setToast({ msg, bad, k: Date.now() }); clearTimeout(window.__qt); window.__qt = setTimeout(() => setToast(null), 3400); }, []);

  const refresh = useCallback(async () => {
    const { data: { session } } = await auth.getSession();
    if (!session) { setUser(null); return; }
    const { data: aal } = await auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') { setNeedMfa(true); setUser(null); return; }
    setNeedMfa(false);
    const { data: { user: u } } = await auth.getUser();
    setUser(u || null);
  }, []);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const err = p.get('error_description');
    if (p.get('mode') === 'reset') sessionStorage.setItem('rq-reset', '1');
    if (err) notify(/provider is not enabled/i.test(err) ? 'Google sign-in is not available right now.' : err, true);
    // let supabase-js finish reading the sign-in code from the URL, then tidy the address bar
    auth.getSession().finally(() => {
      if (p.get('code') || err || p.get('mode')) window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash || '#/library'}`);
      refresh();
    });
    const { data: sub } = auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') { sessionStorage.setItem('rq-reset', '1'); go('login'); } if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT' || ev === 'USER_UPDATED') refresh(); });
    return () => sub.subscription.unsubscribe();
  }, []); // eslint-disable-line

  const signOut = async () => { await auth.signOut({ scope: 'local' }).catch(() => {}); setUser(null); go(''); };
  const [page, a, b] = route;
  const needsAuth = ['library', 'edit', 'host', 'live'].includes(page);

  let view;
  if (user === undefined && needsAuth) view = <div className="screen center"><Spinner /></div>;
  else if (needsAuth && !user) view = <Login next={route.join('/')} mfa={needMfa} />;
  else switch (page) {
    case 'login': view = <Login next={a ? [a, b].filter(Boolean).join('/') : 'library'} mfa={needMfa} />; break;
    case 'library': view = <Library tab={a} />; break;
    case 'edit': view = <Editor id={a === 'new' ? null : a} />; break;
    case 'host': view = <HostSetup quizId={a} />; break;
    case 'live': view = <Host gameId={a} />; break;
    case 'join': case 'play': view = <Play pin={page === 'join' ? a : null} />; break;
    default: view = <Home pin={new URLSearchParams(window.location.hash.split('?')[1] || '').get('pin')} />;
  }

  return (
    <Ctx.Provider value={{ user, notify, refresh, signOut }}>
      <div className="app" key={page}>{view}</div>
      {toast && <div key={toast.k} className={`toast ${toast.bad ? 'bad' : ''}`} role="status">{toast.msg}</div>}
    </Ctx.Provider>
  );
}
