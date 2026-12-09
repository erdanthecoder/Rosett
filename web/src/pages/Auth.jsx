import { useState } from 'react';
import { auth, nice } from '../lib.js';
import { Logo, BlueCheck, GreenCheck } from '../ui.jsx';

const origin = () => (window.location.origin + window.location.pathname.replace(/[^/]*$/, '')).replace(/\/$/, '');

export async function startGoogle() {
  const { error } = await auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${origin()}/`, queryParams: { prompt: 'select_account' } } });
  if (error) alert(nice(error));
}

const strength = (p) => [p.length >= 10, /[A-Z]/.test(p) && /[a-z]/.test(p), /\d/.test(p), /[^A-Za-z0-9]/.test(p)].filter(Boolean).length;

export default function Auth({ onDone, initialMode = 'signin', mfa, notice }) {
  const [mode, setMode] = useState(mfa ? 'mfa' : initialMode);
  const [f, setF] = useState({ name: '', email: '', password: '', code: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(notice || '');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function afterSession() {
    const { data: aal } = await auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') { setMode('mfa'); setErr(''); return; }
    onDone();
  }

  async function submit(e) {
    e.preventDefault(); setErr(''); setOk(''); setBusy(true);
    try {
      if (mode === 'signup') {
        if (strength(f.password) < 3 || f.password.length < 10) throw new Error('Use at least 10 characters with upper & lower case, a number or a symbol.');
        const { data, error } = await auth.signUp({ email: f.email.trim(), password: f.password, options: { data: { name: f.name.trim().slice(0, 80) }, emailRedirectTo: `${origin()}/?mode=verify` } });
        if (error) throw error;
        if (data.user && !data.user.identities?.length) throw new Error('An account with this email already exists. Try signing in.');
        if (data.session) await afterSession();
        else { setMode('signin'); setOk(`Almost there! We sent a confirmation link to ${f.email.trim()}. Open it, then sign in.`); }
      } else if (mode === 'signin') {
        const { error } = await auth.signInWithPassword({ email: f.email.trim(), password: f.password });
        if (error) throw error;
        await afterSession();
      } else if (mode === 'forgot') {
        const { error } = await auth.resetPasswordForEmail(f.email.trim(), { redirectTo: `${origin()}/?mode=reset` });
        if (error) throw error;
        setOk('If that email has an account, a reset link is on its way. Check your inbox.');
      } else if (mode === 'reset') {
        if (strength(f.password) < 3 || f.password.length < 10) throw new Error('Use at least 10 characters with upper & lower case, a number or a symbol.');
        const { error } = await auth.updateUser({ password: f.password });
        if (error) throw error;
        window.history.replaceState(null, '', '/');
        await auth.signOut({ scope: 'others' }).catch(() => {});
        setOk('Password updated ✓'); await afterSession();
      } else if (mode === 'mfa') {
        const { data: fs, error: e1 } = await auth.mfa.listFactors();
        if (e1) throw e1;
        const factor = (fs?.totp || []).find((x) => x.status === 'verified');
        if (!factor) throw new Error('No authenticator found on this account.');
        const { error } = await auth.mfa.challengeAndVerify({ factorId: factor.id, code: f.code.replace(/\s/g, '') });
        if (error) throw new Error('That code didn’t work. Check the time on your phone and try the newest code.');
        onDone();
      }
    } catch (e2) { setErr(nice(e2)); }
    setBusy(false);
  }

  const s = strength(f.password);
  const title = { signin: 'Welcome back', signup: 'Start your book', forgot: 'Forgot your password?', reset: 'Pick a new password', mfa: 'One more step' }[mode];
  const sub = {
    signin: 'your cards missed you', signup: 'free for students, takes 20 seconds',
    forgot: 'we’ll email you a reset link', reset: 'at least 10 characters, make it strong',
    mfa: 'type the 6-digit code from your authenticator app',
  }[mode];

  return (
    <div className="auth">
      <div className="cover-side">
        <div className="label">
          <div className="row" style={{ gap: 10 }}><Logo size={44} /><h1>Rosett</h1></div>
          <div className="lines">
            <div>Name<span>you</span></div>
            <div>Subject<span>all of them</span></div>
            <div>Goal<span>actually understand it</span></div>
          </div>
        </div>
        <p className="blurb">Notes, formula sheets, quizzes and flashcards from real teachers, plus a review plan that counts down to your exam, so it’s still in your head when it matters.</p>
        <div className="stickers">
          <span className="sticker"><BlueCheck /> checked by teachers</span>
          <span className="sticker"><GreenCheck /> Go+ reviewed in 1–3 days</span>
          <span className="sticker">📅 exam in 12 days</span>
        </div>
      </div>
      <div className="formside">
        <form onSubmit={submit}>
                    <h1 style={{ fontSize: 40 }}>{title}</h1>
          <p className="hand" style={{ margin: '4px 0 22px', fontSize: 19, color: 'var(--red)' }}>{sub}</p>
          {err && <div className="err">{err}</div>}
          {ok && <div className="ok">{ok}</div>}

          {(mode === 'signin' || mode === 'signup') && <>
            <button type="button" className="btn block" onClick={startGoogle}>
              <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
              Continue with Google
            </button>
            <div className="divider">or with email</div>
          </>}

          {mode === 'signup' && <div className="field"><label>Full name</label><input className="input" required maxLength={80} value={f.name} onChange={set('name')} placeholder="Amina Haddad" autoComplete="name" /></div>}
          {['signin', 'signup', 'forgot'].includes(mode) && <div className="field"><label>Email</label><input className="input" type="email" required value={f.email} onChange={set('email')} placeholder="you@school.edu" autoComplete="email" /></div>}
          {['signin', 'signup', 'reset'].includes(mode) && <div className="field">
            <label className="row between"><span>Password</span>{mode === 'signin' && <a href="#" onClick={(e) => { e.preventDefault(); setMode('forgot'); setErr(''); }} className="small">Forgot?</a>}</label>
            <input className="input" type="password" required minLength={8} value={f.password} onChange={set('password')} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder="••••••••••" />
            {mode !== 'signin' && f.password && <div className="row" style={{ gap: 4 }}>{[0, 1, 2, 3].map((i) => <i key={i} style={{ flex: 1, height: 4, borderRadius: 4, background: i < s ? ['#E5484D', '#F5A524', '#12B76A', '#12B76A'][s - 1] : 'var(--line)' }} />)}</div>}
          </div>}
          {mode === 'mfa' && <div className="field"><input className="input otp" required autoFocus inputMode="numeric" maxLength={6} value={f.code} onChange={set('code')} placeholder="000000" autoComplete="one-time-code" /></div>}

          <button className="btn primary block" disabled={busy} style={{ height: 48 }}>{busy ? 'One moment…' : { signin: 'Sign in', signup: 'Create account', forgot: 'Send reset link', reset: 'Update password', mfa: 'Verify' }[mode]}</button>

          <p className="small" style={{ marginTop: 18 }}>
            {mode === 'signin' && <>New here? <a href="#" onClick={(e) => { e.preventDefault(); setMode('signup'); setErr(''); }}>Create an account</a></>}
            {mode === 'signup' && <>Already have an account? <a href="#" onClick={(e) => { e.preventDefault(); setMode('signin'); setErr(''); }}>Sign in</a></>}
            {(mode === 'forgot' || mode === 'reset') && <a href="#" onClick={(e) => { e.preventDefault(); setMode('signin'); setErr(''); }}>Back to sign in</a>}
            {mode === 'mfa' && <>
              Lost your phone? Contact Rosett Support.
              {' · '}<a href="#" onClick={async (e) => { e.preventDefault(); await auth.signOut({ scope: 'local' }).catch(() => {}); setMode('signin'); }}>Cancel</a>
            </>}
          </p>
          {mode === 'signup' && <p className="tiny muted">Your password is stored scrambled (bcrypt), and you can turn on 2-step sign-in in Settings.</p>}
        </form>
      </div>
    </div>
  );
}
