import { useEffect, useState } from 'react';
import { auth, api, nice, listRows, Query, updateRow, upload, fileUrl, ago, fmtDate, SUBJECTS } from '../lib.js';
import { useApp, useAsync, usePeople, go, Icon, Avatar, Badges, Spinner, Empty, Modal, Toggle, forgetPerson, BlueCheck, GreenCheck, OwnerBadge } from '../ui.jsx';

export default function Settings({ tab = 'profile' }) {
  const { isOwner, standing, refresh } = useApp();
  const T = [['profile', 'Profile', 'user'], ['security', 'Security', 'shield'], ['plan', 'Plan & badges', 'sparkle'], ...(isOwner ? [['owner', 'Owner console', 'crown']] : [])];
  return <>
    <div className="row between wrap"><div className="pagetitle"><h1>Settings</h1><span className="note">make it yours, keep it locked</span></div>
      <button className="btn danger" onClick={async () => { await auth.signOut({ scope: 'local' }).catch(() => {}); window.location.replace('/'); }}><Icon n="logout" />Sign out</button></div>
    <div className="tabs" style={{ margin: '26px 0 22px' }}>{T.map(([k, l, ic]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => go(`settings/${k}`)}><span className="row" style={{ gap: 6 }}><Icon n={ic} width="16" height="16" />{l}</span></button>)}</div>
    {tab === 'profile' && <Profile />}
    {tab === 'security' && <Security />}
    {tab === 'plan' && <Plan s={standing} />}
    {tab === 'owner' && isOwner && <Owner />}
  </>;
}

function Profile() {
  const { user, profile, setProfile, notify } = useApp();
  const [p, setP] = useState({ ...profile });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setP({ ...p, [k]: e.target.value });
  async function img(k, file) {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) return notify('Use a PNG, JPG, WEBP or GIF image', true);
    if (file.size > 5 * 1024 * 1024) return notify('Images must be under 5 MB', true);
    try { const up = await upload(file, user.$id); setP((x) => ({ ...x, [k]: up.id })); } catch (e) { notify(nice(e), true); }
  }
  async function save() {
    setErr(''); setBusy(true);
    try {
      const username = p.username.toLowerCase().trim();
      if (!/^[a-z0-9_]{3,24}$/.test(username)) throw new Error('Username: 3–24 letters, numbers or underscores.');
      const row = await updateRow('profiles', user.$id, { name: p.name.trim().slice(0, 80) || 'Student', username, bio: (p.bio || '').slice(0, 1200), school: (p.school || '').slice(0, 120), subjects: (p.subjects || '').slice(0, 300), avatarId: p.avatarId || '', bannerId: p.bannerId || '' });
      if (p.name !== user.name) auth.updateUser({ data: { name: row.name } }).catch(() => {});
      forgetPerson(user.$id); setProfile(row); notify('Profile saved ✓');
    } catch (e) { setErr(/unique|already exists|409/i.test(e.message) ? 'That username is taken.' : nice(e)); }
    setBusy(false);
  }
  const picked = (p.subjects || '').split(',').map((s) => s.trim()).filter(Boolean);
  return <div className="col" style={{ gap: 16 }}>
    <div>
      <label className="banner" style={{ display: 'block', cursor: 'pointer', ...(p.bannerId ? { backgroundImage: `url(${fileUrl(p.bannerId)})` } : {}) }}>
        <span className="btn sm" style={{ position: 'absolute', right: 14, bottom: 14 }}><Icon n="upload" />Change background</span>
        <input type="file" hidden accept="image/*" onChange={(e) => img('bannerId', e.target.files[0])} />
      </label>
      <div className="profhead" style={{ paddingBottom: 18 }}>
        <label style={{ cursor: 'pointer', position: 'relative' }}><Avatar p={{ ...profile, ...p }} size={104} />
          <span className="iconbtn" style={{ position: 'absolute', right: 0, bottom: 4, width: 34, height: 34, borderRadius: 99 }}><Icon n="upload" width="16" height="16" /></span>
          <input type="file" hidden accept="image/*" onChange={(e) => img('avatarId', e.target.files[0])} /></label>
        <div style={{ paddingBottom: 6 }}><h2>{p.name || 'Your name'}</h2><span className="muted small">@{p.username}</span></div>
        <button className="btn ghost sm" style={{ marginLeft: 'auto', marginBottom: 8 }} onClick={() => go(`u/${user.$id}`)}><Icon n="eye" />View public profile</button>
      </div>
    </div>
    <div className="card pad">
      {err && <div className="err">{err}</div>}
      <div className="grid g2">
        <div className="field"><label>Display name</label><input className="input" maxLength={80} value={p.name} onChange={set('name')} /></div>
        <div className="field"><label>Username</label><input className="input" maxLength={24} value={p.username} onChange={set('username')} /></div>
      </div>
      <div className="field"><label>School, university or where you teach</label><input className="input" maxLength={120} value={p.school || ''} onChange={set('school')} placeholder="e.g. King’s Academy, Madaba" /></div>
      <div className="field"><label>Bio</label><textarea className="input" maxLength={1200} value={p.bio || ''} onChange={set('bio')} placeholder="What do you study or teach? What are you great at explaining?" /></div>
      <div className="field"><label>Subjects</label><div className="chips" style={{ flexWrap: 'wrap' }}>{SUBJECTS.map((s) => <button type="button" key={s} className={`chip ${picked.includes(s) ? 'on' : ''}`} onClick={() => setP({ ...p, subjects: (picked.includes(s) ? picked.filter((x) => x !== s) : [...picked, s]).join(',') })}>{s}</button>)}</div></div>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn brand" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save profile'}</button></div>
    </div>
  </div>;
}

function Security() {
  const { user, notify } = useApp();
  const [factors, setFactors] = useState(null);
  const [setup, setSetup] = useState(null);
  const [pw, setPw] = useState({ old: '', next: '' });
  const loadF = () => auth.mfa.listFactors().then(({ data }) => setFactors({ totp: (data?.totp || []).find((x) => x.status === 'verified') || null })).catch(() => setFactors({}));
  useEffect(() => { loadF(); }, []);

  async function startTotp() {
    try {
      // clear half-finished setups first
      const { data } = await auth.mfa.listFactors();
      for (const x of data?.all || []) if (x.status !== 'verified') await auth.mfa.unenroll({ factorId: x.id }).catch(() => {});
      const { data: t, error } = await auth.mfa.enroll({ factorType: 'totp', friendlyName: `Rosett ${new Date().toISOString().slice(0, 10)}`, issuer: 'Rosett' });
      if (error) throw error;
      setSetup({ id: t.id, qr: t.totp.qr_code, secret: t.totp.secret, code: '' });
    } catch (e) { notify(nice(e), true); }
  }
  async function confirmTotp() {
    try {
      const { error } = await auth.mfa.challengeAndVerify({ factorId: setup.id, code: setup.code.replace(/\s/g, '') });
      if (error) throw new Error('That code didn’t work. Try the newest code from your app.');
      setSetup(null); loadF(); notify('Two-step verification is on ✓');
    } catch (e) { notify(nice(e), true); }
  }
  async function disableTotp() {
    if (!confirm('Turn off two-step verification? Your account will only be protected by your password.')) return;
    try { const { error } = await auth.mfa.unenroll({ factorId: factors.totp.id }); if (error) throw error; await auth.refreshSession().catch(() => {}); loadF(); notify('Two-step verification turned off'); }
    catch (e) { notify(nice(e), true); }
  }
  async function changePassword() {
    try {
      if (pw.next.length < 10) throw new Error('Use at least 10 characters.');
      const check = await auth.signInWithPassword({ email: user.email, password: pw.old });
      if (check.error) throw new Error('Your current password is incorrect.');
      const { error } = await auth.updateUser({ password: pw.next });
      if (error) throw error;
      await auth.signOut({ scope: 'others' }).catch(() => {});
      setPw({ old: '', next: '' }); notify('Password changed ✓ — other devices were signed out');
    } catch (e) { notify(nice(e), true); }
  }
  const hasPassword = !!user.passwordUpdate;

  return <div className="col" style={{ gap: 16 }}>
    <div className="card pad row wrap" style={{ gap: 16 }}>
      <Icon n="mail" width="24" height="24" />
      <div style={{ flex: 1 }}><b>{user.email}</b><div className="small muted">{user.emailVerification ? `Verified email${user.providers?.includes('google') ? ' · Google connected' : ''}` : 'Not verified yet — verify to secure your account and apply for badges.'}</div></div>
      {user.emailVerification ? <span className="tag green"><Icon n="check" width="12" height="12" />Verified</span>
        : <button className="btn sm" onClick={async () => { const { error } = await auth.resend({ type: 'signup', email: user.email, options: { emailRedirectTo: `${location.origin}${location.pathname.replace(/[^/]*$/, "")}?mode=verify` } }); error ? notify(nice(error), true) : notify('Verification email sent'); }}>Send verification email</button>}
    </div>

    <div className="card pad">
      <div className="row wrap" style={{ gap: 16 }}>
        <Icon n="shield" width="30" height="30" style={{ color: factors?.totp ? '#12A36D' : 'var(--ink)' }} />
        <div style={{ flex: 1, minWidth: 220 }}><b>Authenticator app (2-step verification)</b><div className="small muted">Use Google Authenticator, Microsoft Authenticator, 1Password or Authy. After your password, you’ll enter a 6-digit code.</div></div>
        {factors === null ? <span className="spinner" /> : factors.totp
          ? <div className="row"><span className="tag green">On</span><button className="btn sm danger" onClick={disableTotp}>Turn off</button></div>
          : <button className="btn brand" onClick={startTotp}><Icon n="key" />Set up</button>}
      </div>
    </div>

    {hasPassword && <div className="card pad">
      <h3 style={{ marginBottom: 12 }}>Change password</h3>
      <div className="grid g2"><input className="input" type="password" placeholder="Current password" value={pw.old} onChange={(e) => setPw({ ...pw, old: e.target.value })} autoComplete="current-password" />
        <input className="input" type="password" placeholder="New password (10+ characters)" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" /></div>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}><button className="btn primary" disabled={pw.next.length < 10 || !pw.old} onClick={changePassword}>Update password</button></div>
    </div>}

    <div className="card pad">
      <div className="row between wrap" style={{ gap: 10 }}><div><h3>Where you’re signed in</h3><div className="small muted">Lost a device or used a shared computer? Sign it out from here.</div></div>
        <div className="row"><button className="btn sm" onClick={async () => { await auth.signOut({ scope: 'others' }).catch(() => {}); notify('Signed out of every other device ✓'); }}>Sign out other devices</button>
          <button className="btn sm danger" onClick={async () => { if (confirm('Sign out of every device, including this one?')) { await auth.signOut({ scope: 'global' }).catch(() => {}); location.replace('/'); } }}>Sign out everywhere</button></div></div>
    </div>

    {setup && <Modal onClose={() => setSetup(null)}>
      <h2>Set up your authenticator</h2>
      <p className="small muted">1. Scan this QR code with your authenticator app.<br />2. Enter the 6-digit code it shows.</p>
      <div className="row" style={{ justifyContent: 'center', margin: '10px 0' }}><img src={setup.qr} width="200" height="200" alt="QR code" style={{ borderRadius: 14, border: '1px solid var(--line)', background: '#fff' }} /></div>
      <p className="tiny muted" style={{ textAlign: 'center', wordBreak: 'break-all' }}>Can’t scan? Enter this key: <code>{setup.secret}</code></p>
      <input className="input otp" inputMode="numeric" maxLength={6} placeholder="000000" value={setup.code} onChange={(e) => setSetup({ ...setup, code: e.target.value })} autoFocus />
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}><button className="btn ghost" onClick={() => setSetup(null)}>Cancel</button><button className="btn brand" disabled={setup.code.length < 6} onClick={confirmTotp}>Verify & turn on</button></div>
    </Modal>}
  </div>;
}

function Plan({ s }) {
  const { openSupport } = useApp();
  return <div className="col" style={{ gap: 16 }}>
    <div className="grid g2">
      <div className="plan"><span className="tag">Free</span><h2 style={{ margin: '10px 0 2px' }}>Rosett</h2><div className="muted small">Everything you need to learn.</div>
        <ul><li>Unlimited studying, quizzes & flashcards</li><li>Publish resources — reviewed in <b>4–7 days</b></li><li>Up to 5 resources in review at once</li></ul>
        {!s?.goplus && <div className="tag" style={{ marginTop: 14 }}>Your current plan</div>}</div>
      <div className="plan go"><span className="tag green"><GreenCheck />Go+</span><h2 style={{ margin: '10px 0 2px' }}>Rosett Go+</h2><div className="muted small">For serious creators and teachers.</div>
        <ul><li>Priority review in <b>1–3 days</b></li><li>Queue up to 60 resources at once</li><li>Green Go+ check next to your name</li><li>Sell your resources when payments launch</li></ul>
        <div style={{ marginTop: 14 }}>{s?.goplus ? <span className="tag green">Active on your account</span> : <button className="btn primary" onClick={openSupport}>Request Go+</button>}</div></div>
    </div>
    <div className="card pad">
      <h3 style={{ marginBottom: 12 }}>Badges</h3>
      <div className="col" style={{ gap: 14 }}>
        <div className="row top"><BlueCheck /><div style={{ flex: 1 }}><b>Teacher Verified</b><div className="small muted">For teachers and well-educated students who publish detailed, serious, high-quality resources. Reviewed by the Rosett owner.</div></div>{s?.verified ? <span className="tag green">You have this</span> : <button className="btn sm" onClick={openSupport}>Apply</button>}</div>
        <div className="row top"><GreenCheck /><div style={{ flex: 1 }}><b>Go+ member</b><div className="small muted">Shown on everyone with Rosett Go+.</div></div>{s?.goplus && <span className="tag green">You have this</span>}</div>
        <div className="row top"><OwnerBadge /><div style={{ flex: 1 }}><b>Owner</b><div className="small muted">Only one person has this — the founder of Rosett. A cherry-red wax seal.</div></div>{s?.owner && <span className="tag green">That’s you 👑</span>}</div>
      </div>
    </div>
  </div>;
}

/* ======================= Owner console ======================= */
function Owner() {
  const [t, setT] = useState('queue');
  return <>
    <div className="tabs" style={{ marginBottom: 16 }}>{[['queue', 'Review queue'], ['people', 'People & badges'], ['inbox', 'Support inbox']].map(([k, l]) => <button key={k} className={t === k ? 'on' : ''} onClick={() => setT(k)}>{l}</button>)}</div>
    {t === 'queue' && <Queue />}{t === 'people' && <People />}{t === 'inbox' && <Inbox />}
  </>;
}

function Queue() {
  const { notify } = useApp();
  const { data, loading, reload } = useAsync(async () => {
    const q = [Query.equal('status', 'pending'), Query.orderDesc('priority'), Query.orderAsc('reviewDue'), Query.limit(100)];
    const [res, books] = await Promise.all([listRows('resources', q), listRows('books', [Query.equal('status', 'pending'), Query.limit(50)])]);
    return { res, books };
  }, []);
  const people = usePeople([...(data?.res || []), ...(data?.books || [])].map((r) => r.authorId));
  async function decide(table, id, decision) {
    const note = decision === 'reject' ? prompt('What should the author improve?') : '';
    if (note === null) return;
    try { await api('review', { table, id, decision, note }); notify(decision === 'approve' ? 'Approved & published' : 'Sent back'); reload(); } catch (e) { notify(nice(e), true); }
  }
  if (loading) return <Spinner />;
  const items = [...data.books.map((b) => ({ ...b, _t: 'books' })), ...data.res.map((r) => ({ ...r, _t: 'resources' }))];
  if (!items.length) return <div className="card"><Empty icon="check" title="Queue is empty">Nothing waiting for review. 🎉</Empty></div>;
  return <div className="card">{items.map((r) => { const late = new Date(r.reviewDue) < new Date(); return (
    <div key={r.$id} className="listrow" style={{ cursor: 'default', flexWrap: 'wrap' }}>
      <Avatar p={people.profile(r.authorId)} size={36} />
      <div style={{ flex: 1, minWidth: 200 }}>
        <a href={`#/${r._t === 'books' ? 'b' : 'r'}/${r.$id}`}><b>{r.title}</b></a> {r.priority ? <span className="tag green">Go+</span> : null} {r._t === 'books' && <span className="tag">Book</span>}
        <div className="small muted">{people.profile(r.authorId)?.name} <Badges s={people.standing(r.authorId)} /> · {r.subject} · <span style={{ color: late ? 'var(--red)' : undefined }}>due {fmtDate(r.reviewDue)}</span></div>
      </div>
      <button className="btn sm" onClick={() => go(`${r._t === 'books' ? 'b' : 'r'}/${r.$id}`)}><Icon n="eye" />Open</button>
      <button className="btn sm danger" onClick={() => decide(r._t, r.$id, 'reject')}>Request changes</button>
      <button className="btn sm primary" onClick={() => decide(r._t, r.$id, 'approve')}><Icon n="check" />Approve</button>
    </div>); })}</div>;
}

function People() {
  const { notify, user } = useApp();
  const [q, setQ] = useState('');
  const { data, loading, reload } = useAsync(async () => {
    const qs = [Query.orderDesc('$createdAt'), Query.limit(50)];
    if (q.trim()) qs.push(Query.or([Query.contains('name', q.trim()), Query.contains('username', q.trim().toLowerCase())]));
    const ps = await listRows('profiles', qs);
    const st = ps.length ? await listRows('standing', [Query.equal('$id', ps.map((p) => p.$id)), Query.limit(100)]) : [];
    return ps.map((p) => ({ p, s: st.find((x) => x.$id === p.$id) || {} }));
  }, [q]);
  async function setBadge(uid, badge, value) {
    try { await api('setBadge', { userId: uid, badge, value }); forgetPerson(uid); notify(`${badge === 'verified' ? 'Teacher Verified' : 'Go+'} ${value ? 'granted' : 'removed'}`); reload(); } catch (e) { notify(nice(e), true); }
  }
  return <>
    <input className="input" style={{ maxWidth: 360, marginBottom: 14 }} placeholder="Search by name or username…" value={q} onChange={(e) => setQ(e.target.value)} />
    {loading ? <Spinner /> : <div className="card">
      <div className="listrow tiny muted bold" style={{ cursor: 'default' }}><span style={{ flex: 1 }}>Person</span><span style={{ width: 80, textAlign: 'center' }}>Verified</span><span style={{ width: 80, textAlign: 'center' }}>Go+</span><span style={{ width: 96 }} /></div>
      {data.map(({ p, s }) => <div key={p.$id} className="listrow" style={{ cursor: 'default' }}>
        <div className="row" style={{ flex: 1, minWidth: 0 }}><Avatar p={p} size={34} /><div style={{ minWidth: 0 }}><a href={`#/u/${p.$id}`}><b>{p.name}</b></a> <Badges s={s} /><div className="tiny muted">@{p.username} · joined {fmtDate(p.$createdAt)}</div></div></div>
        <span style={{ width: 80, display: 'grid', placeItems: 'center' }}><Toggle on={!!s.verified} onClick={() => setBadge(p.$id, 'verified', !s.verified)} /></span>
        <span style={{ width: 80, display: 'grid', placeItems: 'center' }}><Toggle on={!!s.goplus} onClick={() => setBadge(p.$id, 'goplus', !s.goplus)} /></span>
        <span style={{ width: 96 }}>{p.$id !== user.$id && <button className="btn sm danger" onClick={async () => { const on = confirm(`Suspend ${p.name}? They won’t be able to sign in. (Cancel = restore access)`); try { await api('suspend', { userId: p.$id, suspend: on }); notify(on ? 'Account suspended' : 'Access restored'); } catch (e) { notify(nice(e), true); } }}>Suspend</button>}</span>
      </div>)}
    </div>}
  </>;
}

function Inbox() {
  const { notify } = useApp();
  const [filter, setFilter] = useState('open');
  const [open, setOpen] = useState(null);
  const { data, loading, reload } = useAsync(() => listRows('tickets', [...(filter === 'all' ? [] : [Query.equal('status', filter)]), Query.orderDesc('$createdAt'), Query.limit(100)]), [filter]);
  return <>
    <div className="chips" style={{ marginBottom: 12 }}>{['open', 'answered', 'closed', 'all'].map((f) => <button key={f} className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>{f}</button>)}</div>
    {loading ? <Spinner /> : !data.length ? <div className="card"><Empty icon="inbox" title="Inbox zero" /></div> : <div className="card">{data.map((t) => <div key={t.$id} className="listrow" onClick={() => setOpen({ ...t })}>
      <span className={`tag ${t.kind === 'verification' ? 'brand' : t.kind === 'goplus' ? 'green' : t.kind === 'report' ? 'red' : ''}`}>{t.kind}</span>
      <div style={{ flex: 1, minWidth: 0 }}><b>{t.subject}</b><div className="small muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.userName} · {t.message}</div></div><span className="tiny muted">{ago(t.$createdAt)}</span></div>)}</div>}
    {open && <Modal onClose={() => setOpen(null)}>
      <span className="tag">{open.kind}</span><h3 style={{ margin: '10px 0 4px' }}>{open.subject}</h3>
      <div className="small muted">{open.userName} · {open.email} · <a href={`#/u/${open.userId}`} onClick={() => setOpen(null)}>profile</a></div>
      <div className="msg" style={{ margin: '12px 0' }}>{open.message}</div>
      <textarea className="input" value={open.reply} onChange={(e) => setOpen({ ...open, reply: e.target.value })} placeholder="Reply as Rosett Support…" />
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
        <button className="btn" onClick={async () => { await api('replyTicket', { id: open.$id, reply: open.reply, close: true }); notify('Closed'); setOpen(null); reload(); }}>Reply & close</button>
        <button className="btn primary" disabled={!open.reply?.trim()} onClick={async () => { try { await api('replyTicket', { id: open.$id, reply: open.reply }); notify('Reply sent ✓'); setOpen(null); reload(); } catch (e) { notify(nice(e), true); } }}>Send reply</button></div>
    </Modal>}
  </>;
}
