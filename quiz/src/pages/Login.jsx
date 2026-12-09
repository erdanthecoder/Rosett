import { useState } from 'react';
import { auth, nice, go } from '../lib.js';
import { ArrowLeft } from 'lucide-react';
import { useApp, Brand } from '../ui.jsx';

const strength = (p) => [p.length >= 10, /[A-Z]/.test(p) && /[a-z]/.test(p), /\d/.test(p), /[^A-Za-z0-9]/.test(p)].filter(Boolean).length;

export default function Login({ next = 'library', mfa }) {
  const { refresh } = useApp();
  const [mode, setMode] = useState(mfa ? 'mfa' : sessionStorage.getItem('rq-reset') ? 'reset' : 'signin');
  const [f, setF] = useState({ name: '', email: '', password: '', code: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const home = window.location.origin + window.location.pathname.replace(/[^/]*$/, '');

  async function done() {
    const { data: aal } = await auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') { setMode('mfa'); return; }
    await refresh(); go(next || 'library');
  }
  async function google() {
    setErr('');
    const { error } = await auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${home}#/${next || 'library'}`, queryParams: { prompt: 'select_account' } } });
    if (error) setErr(nice(error));
  }
  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr(''); setOk('');
    try {
      if (mode === 'signup') {
        if (strength(f.password) < 3 || f.password.length < 10) throw new Error('Use at least 10 characters with upper & lower case, a number or a symbol.');
        const { data, error } = await auth.signUp({ email: f.email.trim(), password: f.password, options: { data: { name: f.name.trim().slice(0, 80) }, emailRedirectTo: `${home}#/library` } });
        if (error) throw error;
        if (data.user && !data.user.identities?.length) throw new Error('An account with this email already exists. Try signing in.');
        if (data.session) await done(); else { setMode('signin'); setOk(`Check ${f.email.trim()} for a confirmation link, then sign in.`); }
      } else if (mode === 'signin') {
        const { error } = await auth.signInWithPassword({ email: f.email.trim(), password: f.password });
        if (error) throw error;
        await done();
      } else if (mode === 'forgot') {
        const { error } = await auth.resetPasswordForEmail(f.email.trim(), { redirectTo: `${home}?mode=reset#/login` });
        if (error) throw error;
        setOk('If that email has an account, a reset link is on its way. Open it in this browser.');
      } else if (mode === 'reset') {
        if (strength(f.password) < 3 || f.password.length < 10) throw new Error('Use at least 10 characters with upper & lower case, a number or a symbol.');
        const { error } = await auth.updateUser({ password: f.password });
        if (error) throw error;
        sessionStorage.removeItem('rq-reset');
        await auth.signOut({ scope: 'others' }).catch(() => {});
        await done();
      } else if (mode === 'mfa') {
        const { data } = await auth.mfa.listFactors();
        const factor = (data?.totp || []).find((x) => x.status === 'verified');
        if (!factor) throw new Error('No authenticator found.');
        const { error } = await auth.mfa.challengeAndVerify({ factorId: factor.id, code: f.code.replace(/\s/g, '') });
        if (error) throw new Error('That code didn’t work. Try the newest code.');
        await refresh(); go(next || 'library');
      }
    } catch (e2) { setErr(nice(e2)); }
    setBusy(false);
  }
  const s = strength(f.password);
  return (
    <div className="screen login">
      <div className="logincard">
        <Brand />
        <h1>{{ signin: 'Welcome back', signup: 'Create your account', forgot: 'Reset password', reset: 'Pick a new password', mfa: 'One more step' }[mode]}</h1>
        <p className="muted">{mode === 'mfa' ? 'Enter the 6-digit code from your authenticator app.' : 'One Rosett account works for both Rosett Resources and Rosett Quizzing. Players only need a game PIN.'}</p>
        {err && <div className="alert bad">{err}</div>}
        {ok && <div className="alert good">{ok}</div>}
        <form onSubmit={submit} className="col">
          {(mode === 'signin' || mode === 'signup') && <>
            <button type="button" className="btn block google" onClick={google}>
              <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
              Continue with Google</button>
            <div className="or">or with email</div>
          </>}
          {mode === 'signup' && <input className="input" required maxLength={80} placeholder="Your name" value={f.name} onChange={set('name')} autoComplete="name" />}
          {mode !== 'mfa' && mode !== 'reset' && <input className="input" type="email" required placeholder="Email" value={f.email} onChange={set('email')} autoComplete="email" />}
          {(mode === 'signin' || mode === 'signup' || mode === 'reset') && <input className="input" type="password" required minLength={8} placeholder="Password" value={f.password} onChange={set('password')} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} />}
          {(mode === 'signup' || mode === 'reset') && f.password && <div className="meter">{[0, 1, 2, 3].map((i) => <i key={i} className={i < s ? `on s${s}` : ''} />)}</div>}
          {mode === 'mfa' && <input className="input otp" required autoFocus inputMode="numeric" maxLength={6} placeholder="000000" value={f.code} onChange={set('code')} autoComplete="one-time-code" />}
          <button className="btn primary big block" disabled={busy}>{busy ? 'One moment…' : { signin: 'Sign in', signup: 'Create account', forgot: 'Send reset link', reset: 'Save new password', mfa: 'Verify' }[mode]}</button>
        </form>
        <p className="small center-text">
          {mode === 'signin' && <><a href="#" onClick={(e) => { e.preventDefault(); setMode('signup'); setErr(''); }}>Create an account</a> · <a href="#" onClick={(e) => { e.preventDefault(); setMode('forgot'); setErr(''); }}>Forgot password?</a></>}
          {mode === 'signup' && <>Have an account? <a href="#" onClick={(e) => { e.preventDefault(); setMode('signin'); setErr(''); }}>Sign in</a></>}
          {(mode === 'forgot' || mode === 'mfa') && <a href="#" onClick={async (e) => { e.preventDefault(); if (mode === 'mfa') await auth.signOut({ scope: 'local' }); setMode('signin'); setErr(''); }}>Back to sign in</a>}
        </p>
        <a className="small muted center-text backlink" href="#/"><ArrowLeft size={14} />Join a game instead</a>
      </div>
    </div>
  );
}
