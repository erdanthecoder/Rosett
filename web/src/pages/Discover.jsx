import { useEffect, useState } from 'react';
import { listRows, getRow, Query, SUBJECTS, KINDS, api, nice, md, parse, fileUrl, downloadUrl, fmtSize, fmtDate, ago, savePrefs, createOwnRow } from '../lib.js';
import { useApp, useAsync, usePeople, go, Icon, ResourceCard, BookCard, Spinner, Empty, Avatar, Badges, StarInput, Modal, Spine, subjectFlat, subjectColor } from '../ui.jsx';
import { QuizPlayer, FlashPlayer } from './Study.jsx';

const hashQuery = () => new URLSearchParams(window.location.hash.split('?')[1] || '').get('q') || '';

export function Discover() {
  const [q, setQ] = useState(hashQuery);
  const [subject, setSubject] = useState('');
  const [kind, setKind] = useState('');
  const [sort, setSort] = useState('new');
  useEffect(() => { const f = (e) => setQ(e.detail || ''); window.addEventListener('ck-search', f); return () => window.removeEventListener('ck-search', f); }, []);

  const { data, loading } = useAsync(async () => {
    const base = [Query.equal('status', 'approved'), Query.limit(48)];
    if (subject) base.push(Query.equal('subject', subject));
    if (kind) base.push(Query.equal('kind', kind));
    base.push(sort === 'top' ? Query.orderDesc('rating') : Query.orderDesc('$createdAt'));
    let rows;
    if (q.trim()) {
      const [a, b] = await Promise.all([
        listRows('resources', [...base, Query.search('title', q.trim())]).catch(() => []),
        listRows('resources', [...base, Query.contains('summary', q.trim())]).catch(() => []),
      ]);
      const seen = new Set(); rows = [...a, ...b].filter((r) => !seen.has(r.$id) && seen.add(r.$id));
    } else rows = await listRows('resources', base);
    const bq = [Query.equal('status', 'approved'), Query.orderDesc('$createdAt'), Query.limit(12)];
    if (subject) bq.push(Query.equal('subject', subject));
    const books = kind || q ? [] : await listRows('books', bq).catch(() => []);
    const teachers = q.trim() ? await listRows('profiles', [Query.or([Query.contains('name', q.trim()), Query.contains('username', q.trim().toLowerCase())]), Query.limit(8)]).catch(() => []) : [];
    return { rows, books, teachers };
  }, [q, subject, kind, sort]);
  const people = usePeople([...(data?.rows || []), ...(data?.books || [])].map((r) => r.authorId).concat((data?.teachers || []).map((t) => t.$id)));

  return (
    <>
      <div className="pagetitle"><h1>Discover</h1><span className="note">{q ? `looking for “${q}”` : 'pinned up by teachers & top students'}</span></div>
      <div className="row wrap between" style={{ margin: '18px 0 8px' }}>
        <div className="chips" role="group" aria-label="Subject">
          <button className={`chip ${!subject ? 'on' : ''}`} onClick={() => setSubject('')}>Every subject</button>
          {SUBJECTS.map((s) => <button key={s} style={{ '--c': subjectFlat(s) }} className={`chip ${subject === s ? 'on' : ''}`} onClick={() => setSubject(s === subject ? '' : s)}>{s}</button>)}
        </div>
      </div>
      <div className="row wrap between" style={{ marginBottom: 8 }}>
        <div className="chips" role="group" aria-label="Type">
          <button className={`chip ${!kind ? 'on' : ''}`} style={{ '--c': '#E3E8F2' }} onClick={() => setKind('')}>Any type</button>
          {Object.entries(KINDS).map(([k, v]) => <button key={k} style={{ '--c': '#E3E8F2' }} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k === kind ? '' : k)}>{v}</button>)}
        </div>
        <div className="row small">Sort:
          <button className={`chip ${sort === 'new' ? 'on' : ''}`} onClick={() => setSort('new')}>newest</button>
          <button className={`chip ${sort === 'top' ? 'on' : ''}`} onClick={() => setSort('top')}>top rated</button>
          {q && <button className="btn sm ghost" onClick={() => { setQ(''); go('discover'); }}>Clear search</button>}
        </div>
      </div>

      {!!data?.teachers?.length && <><div className="sectionhead"><h2>People</h2></div>
        <div className="row wrap" style={{ gap: 14 }}>{data.teachers.map((t) => <a key={t.$id} href={`#/u/${t.$id}`} className="sheet row" style={{ padding: '10px 16px', textDecoration: 'none', color: 'inherit' }}><Avatar p={t} size={40} /><div><b>{t.name}</b> <Badges s={people.standing(t.$id)} /><div className="small muted">@{t.username}{t.school ? `, ${t.school}` : ''}</div></div></a>)}</div></>}

      {!!data?.books?.length && <><div className="sectionhead"><h2>The bookshelf</h2><span className="hand" style={{ fontSize: 17 }}>pull one out</span></div>
        <div className="shelf">{data.books.map((b) => <Spine key={b.$id} b={b} />)}</div></>}

      <div className="sectionhead"><h2>{q ? 'What we found' : 'On the board'}</h2><span className="small muted">{data?.rows?.length || 0} handouts</span></div>
      {loading ? <div className="cards">{[1, 2, 3].map((i) => <div key={i} className="skel" style={{ height: 210 }} />)}</div>
        : data?.rows?.length ? <div className="cards">{data.rows.map((r) => <ResourceCard key={r.$id} r={r} people={people} />)}</div>
          : <div className="sheet tape" style={{ maxWidth: 520 }}><h3>Nothing pinned here yet.</h3><p className="small" style={{ margin: '6px 0 14px' }}>Try another subject, or pin up the first one yourself.</p><button className="btn primary" onClick={() => go('edit/new')}>Write a resource</button></div>}
    </>
  );
}

export function ResourceView({ id }) {
  const { user, isOwner, notify, refresh } = useApp();
  const { data: r, loading, error, reload } = useAsync(() => getRow('resources', id), [id]);
  const people = usePeople(r ? [r.authorId] : []);
  const [mode, setMode] = useState(null);
  const [viewFile, setViewFile] = useState(null);
  const [rate, setRate] = useState(null);
  const [saved, setSaved] = useState((user.prefs?.saved || []).includes(id));
  const ratings = useAsync(() => (r?.status === 'approved' ? listRows('ratings', [Query.equal('resourceId', id), Query.orderDesc('$updatedAt'), Query.limit(20)]) : []), [id, r?.status, r?.ratings]);
  const book = useAsync(() => (r?.bookId ? getRow('books', r.bookId).catch(() => null) : null), [r?.bookId]);
  const rp = usePeople((ratings.data || []).map((x) => x.userId));

  if (loading) return <Spinner />;
  if (error || !r) return <div className="card"><Empty icon="eye" title="Resource not available">It may still be in review, or it was removed.</Empty></div>;

  const files = parse(r.files), formulas = parse(r.formulas), cards = parse(r.cards);
  const questions = parse(r.questions).map((q, i) => ({ ...q, _index: i }));
  const mine = r.authorId === user.$id;
  const author = people.profile(r.authorId);

  async function toggleSave() {
    const list = new Set(user.prefs?.saved || []);
    saved ? list.delete(id) : list.add(id);
    try { await savePrefs({ ...user.prefs, saved: [...list].slice(-200) }); } catch (e) { notify(nice(e), true); return; }
    user.prefs = { ...user.prefs, saved: [...list] }; setSaved(!saved); notify(saved ? 'Removed from saved' : 'Saved to your Home');
  }
  async function addToRevision() {
    const set = await createOwnRow('sets', { userId: user.$id, title: r.title.slice(0, 120), subject: r.subject, cards: JSON.stringify(cards.map((c) => ({ ...c, box: 0 }))), questions: JSON.stringify(questions.map(({ _index, ...q }) => q)), sourceId: r.$id, examDate: null }, user.$id);
    notify('Added to your revision ✓'); go(`study/${set.$id}`);
  }
  async function finished(score, total) {
    if (!total) return;
    await createOwnRow('attempts', { userId: user.$id, refId: r.$id, refType: 'resource', refTitle: r.title.slice(0, 160), score, total }, user.$id).catch(() => {});
  }
  async function review(decision) {
    const note = decision === 'reject' ? prompt('What should the author improve? (they will see this)') : '';
    if (decision === 'reject' && note === null) return;
    try { await api('review', { table: 'resources', id: r.$id, decision, note }); notify(decision === 'approve' ? 'Published ✓' : 'Sent back to the author'); reload(); } catch (e) { notify(nice(e), true); }
  }

  return (
    <>
      <button className="btn ghost sm" onClick={() => history.back()} style={{ marginBottom: 8 }}><Icon n="arrowL" />Back</button>
      {r.status !== 'approved' && <div className={r.status === 'rejected' ? 'err' : 'ok'} style={{ background: r.status === 'pending' ? 'var(--gold-soft)' : undefined, color: r.status === 'pending' ? '#8A5A00' : undefined }}>
        {r.status === 'pending' ? `In review — only you${isOwner ? ' (owner)' : ' and the Rosett team'} can see this. Expected decision by ${fmtDate(r.reviewDue)}.` : `Needs changes: ${r.reviewNote || 'see support for details.'}`}
        {isOwner && r.status === 'pending' && <span className="row" style={{ marginTop: 10 }}><button className="btn sm primary" onClick={() => review('approve')}><Icon n="check" />Approve & publish</button><button className="btn sm danger" onClick={() => review('reject')}>Request changes</button></span>}
      </div>}
      <div className="reader">
        <div className="col" style={{ gap: 18, minWidth: 0 }}>
          <div>
            <div className="row wrap" style={{ gap: 10, marginBottom: 10 }}><span className="hl bold" style={{ background: subjectColor(r.subject) }}>{r.subject}</span>{r.level && <span className="small muted">{r.level}</span>}<span className="redpen" style={{ fontSize: 17 }}>{KINDS[r.kind]}</span>
              {book.data && <a className="tag gold" href={`#/b/${book.data.$id}`}><Icon n="book" width="12" height="12" />{book.data.title}{r.unit ? ` · Unit ${r.unit}` : ''}</a>}</div>
            <h1 style={{ fontSize: 42, maxWidth: '22ch' }}>{r.title}</h1>
            {r.summary && <p className="muted" style={{ fontSize: 17, margin: '8px 0 0' }}>{r.summary}</p>}
          </div>

          {(questions.length > 0 || cards.length > 0) && <div className="tabs">
            <button className={!mode ? 'on' : ''} onClick={() => setMode(null)}>Read it</button>
            {questions.length > 0 && <button className={mode === 'quiz' ? 'on' : ''} onClick={() => setMode('quiz')}>Quiz · {questions.length}</button>}
            {cards.length > 0 && <button className={mode === 'cards' ? 'on' : ''} onClick={() => setMode('cards')}>Flashcards · {cards.length}</button>}
          </div>}

          {mode === 'quiz' && <QuizPlayer questions={questions} resourceId={r.status === 'approved' && !mine ? r.$id : null} onFinish={finished} onExit={() => setMode(null)} />}
          {mode === 'cards' && <FlashPlayer cards={cards} onDone={() => setMode(null)} />}
          {!mode && <>
            {formulas.length > 0 && <div><h3 style={{ marginBottom: 10 }}>Formulas & word equations</h3>
              <div className="grid g2">{formulas.map((f, i) => <div key={i} className="formula"><b className="small">{f.name}</b><div className="expr" dangerouslySetInnerHTML={{ __html: md(f.expr).replace(/^<p>|<\/p>$/g, '') }} />{f.words && <div className="words">{f.words}</div>}</div>)}</div></div>}
            {r.body && <div className="prose" dangerouslySetInnerHTML={{ __html: md(r.body) }} />}
            {files.length > 0 && <div><h3 style={{ marginBottom: 10 }}>Files</h3><div className="col" style={{ gap: 8 }}>
              {files.map((f) => <div key={f.id} className="filerow"><span className="fi">{(f.name.split('.').pop() || 'file').slice(0, 4).toUpperCase()}</span>
                <div style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</b><span className="tiny muted">{fmtSize(f.size)}</span></div>
                {/pdf|image|text/.test(f.mime) && <button className="btn sm" onClick={() => setViewFile(f)}><Icon n="eye" />View</button>}
                <a className="btn sm" href={downloadUrl(f.id, f.name)} aria-label={`Download ${f.name}`}><Icon n="download" /></a></div>)}
            </div></div>}
          </>}
        </div>

        <div className="col" style={{ position: 'sticky', top: 20, gap: 20 }}>
          <div className="sheet tape col" style={{ gap: 14, transform: 'rotate(.8deg)' }}>
            <a className="row" href={`#/u/${r.authorId}`} style={{ color: 'inherit' }}><Avatar p={author} size={46} /><div style={{ minWidth: 0 }}><b>{author?.name || '…'}</b> <Badges s={people.standing(r.authorId)} /><div className="small muted">@{author?.username} · {ago(r.$createdAt)}</div></div></a>
            <div className="row" style={{ gap: 10 }}><span className="stars" style={{ fontSize: 24 }}>{r.ratings ? `${r.rating.toFixed(1)} ★` : 'no stars yet'}</span>{r.ratings > 0 && <span className="small muted">from {r.ratings} student{r.ratings === 1 ? '' : 's'}</span>}</div>
            {r.status === 'approved' && <>
              {(cards.length > 0 || questions.length > 0) && <button className="btn brand block" onClick={addToRevision}><Icon n="cards" />Add to my revision</button>}
              <button className="btn block" onClick={toggleSave}><Icon n="bookmark" fill={saved ? 'currentColor' : 'none'} />{saved ? 'Saved' : 'Save for later'}</button>
              {!mine && <button className="btn block" onClick={() => setRate({ stars: 5, comment: '' })}><Icon n="star" />Rate this resource</button>}
            </>}
            {(mine || isOwner) && <div className="row"><button className="btn sm block" onClick={() => go(`edit/${r.$id}`)}><Icon n="edit" />Edit</button>
              <button className="btn sm danger" onClick={async () => { if (confirm('Delete this resource and its files permanently?')) { try { await api('deleteResource', { id: r.$id }); notify('Deleted'); go('studio'); } catch (e) { notify(nice(e), true); } } }}><Icon n="trash" /></button></div>}
            <div className="hand" style={{ fontSize: 16, borderTop: '1.5px dashed var(--line)', paddingTop: 10 }}>Free while Rosett is in test. Paid resources are coming later.</div>
          </div>
          {!!ratings.data?.length && <div className="sheet"><h3 style={{ marginBottom: 10 }}>What students said</h3>
            {ratings.data.filter((x) => x.comment).slice(0, 6).map((x) => <div key={x.$id} style={{ marginBottom: 12 }}><div className="row small" style={{ gap: 6 }}><Avatar p={rp.profile(x.userId)} size={22} /><b>{rp.profile(x.userId)?.name}</b><span className="stars">{'★'.repeat(x.stars)}</span></div><p className="small" style={{ margin: '4px 0 0' }}>{x.comment}</p></div>)}
            {!ratings.data.some((x) => x.comment) && <p className="small muted">{ratings.data.length} star ratings, no written reviews yet.</p>}
          </div>}
        </div>
      </div>

      {viewFile && <Modal wide onClose={() => setViewFile(null)}><div className="row between" style={{ marginBottom: 12 }}><b>{viewFile.name}</b><button className="iconbtn" onClick={() => setViewFile(null)}><Icon n="x" /></button></div>
        {/image/.test(viewFile.mime) ? <img src={fileUrl(viewFile.id)} alt="" style={{ borderRadius: 12 }} /> : <iframe className="viewer" src={fileUrl(viewFile.id)} title={viewFile.name} sandbox="allow-same-origin allow-scripts allow-popups allow-downloads" />}</Modal>}
      {rate && <Modal onClose={() => setRate(null)}>
        <h2>Rate “{r.title}”</h2><p className="muted small">Honest ratings help great teachers get verified.</p>
        <StarInput value={rate.stars} onChange={(stars) => setRate({ ...rate, stars })} />
        <textarea className="input" style={{ marginTop: 12 }} maxLength={500} placeholder="What helped you? (optional)" value={rate.comment} onChange={(e) => setRate({ ...rate, comment: e.target.value })} />
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}><button className="btn ghost" onClick={() => setRate(null)}>Cancel</button>
          <button className="btn primary" onClick={async () => { try { await api('rate', { id: r.$id, ...rate }); notify('Thanks for rating ✓'); setRate(null); reload(); } catch (e) { notify(nice(e), true); } }}>Submit</button></div>
      </Modal>}
    </>
  );
}

export function BookView({ id }) {
  const { user, isOwner, notify } = useApp();
  const { data, loading, error, reload } = useAsync(async () => {
    const b = await getRow('books', id);
    const res = await listRows('resources', [Query.equal('bookId', id), Query.orderAsc('unit'), Query.limit(100)]);
    return { b, res };
  }, [id]);
  const people = usePeople(data ? [data.b.authorId, ...data.res.map((r) => r.authorId)] : []);
  if (loading) return <Spinner />;
  if (error) return <div className="card"><Empty title="Book not available">It may still be in review.</Empty></div>;
  const { b, res } = data;
  const units = parse(b.units);
  const bookFile = parse(b.bookFile, null);
  const mine = b.authorId === user.$id;
  return (
    <>
      <button className="btn ghost sm" onClick={() => history.back()} style={{ marginBottom: 8 }}><Icon n="arrowL" />Back</button>
      {b.status === 'pending' && <div className="ok" style={{ background: 'var(--gold-soft)', color: '#8A5A00' }}>In review — expected by {fmtDate(b.reviewDue)}.
        {isOwner && <span className="row" style={{ marginTop: 8 }}><button className="btn sm primary" onClick={async () => { await api('review', { table: 'books', id, decision: 'approve' }); notify('Book published'); reload(); }}>Approve book</button></span>}</div>}
      <div className="row top wrap" style={{ gap: 28 }}>
        {b.coverId ? <img className="cover" style={{ width: 130, height: 176 }} src={fileUrl(b.coverId)} alt="" /> : <div className="cover" style={{ width: 130, height: 176, fontSize: 16 }}>{b.title}</div>}
        <div className="col" style={{ gap: 8, flex: 1 }}>
          <span className="row" style={{ gap: 10 }}><span className="hl bold" style={{ background: subjectColor(b.subject) }}>{b.subject}</span>{b.level && <span className="small muted">{b.level}</span>}</span>
          <h1>{b.title}</h1>
          <a href={`#/u/${b.authorId}`} className="row small" style={{ gap: 6, color: 'var(--ink2)' }}><Avatar p={people.profile(b.authorId)} size={24} />{people.profile(b.authorId)?.name}<Badges s={people.standing(b.authorId)} /></a>
          {b.description && <p className="muted" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{b.description}</p>}
          <div className="row wrap">{bookFile && <a className="btn sm" href={downloadUrl(bookFile.id, bookFile.name)}><Icon n="download" />Book file ({fmtSize(bookFile.size)})</a>}
            {mine && <><button className="btn sm" onClick={() => go(`book/${id}`)}><Icon n="edit" />Edit book</button><button className="btn sm brand" onClick={() => go(`edit/new/${id}`)}><Icon n="plus" />Add unit resource</button></>}</div>
        </div>
      </div>
      {units.map((u) => { const list = res.filter((r) => r.unit === u.n); return (
        <div key={u.n}><div className="sectionhead"><h2><span className="redpen" style={{ fontSize: 24, marginRight: 10 }}>Unit {u.n}</span>{u.title}</h2><span className="small muted">{list.length} resource{list.length === 1 ? '' : 's'}</span></div>
          {list.length ? <div className="cards">{list.map((r) => <ResourceCard key={r.$id} r={r} people={people} status />)}</div> : <p className="small muted">No resources for this unit yet.</p>}</div>); })}
      {!units.length && <div className="card" style={{ marginTop: 16 }}><Empty icon="book" title="No units yet">The author hasn’t added units to this book.</Empty></div>}
    </>
  );
}

export function ProfileView({ id }) {
  const { user } = useApp();
  const { data, loading, error } = useAsync(async () => {
    const [p, s, res, books] = await Promise.all([
      getRow('profiles', id), getRow('standing', id).catch(() => null),
      listRows('resources', [Query.equal('authorId', id), Query.orderDesc('$createdAt'), Query.limit(60)]),
      listRows('books', [Query.equal('authorId', id), Query.limit(20)]),
    ]);
    return { p, s, res, books };
  }, [id]);
  const people = usePeople([id]);
  if (loading) return <Spinner />;
  if (error) return <div className="card"><Empty icon="user" title="Profile not found" /></div>;
  const { p, s, res, books } = data;
  const avg = res.filter((r) => r.ratings).reduce((a, r, _, arr) => a + r.rating / arr.length, 0);
  return (
    <>
      <div className="banner" style={p.bannerId ? { backgroundImage: `url(${fileUrl(p.bannerId)})` } : null} />
      <div className="profhead">
        <Avatar p={p} size={112} />
        <div style={{ paddingBottom: 8, flex: 1 }}>
          <div className="row wrap" style={{ gap: 8 }}><h1>{p.name}</h1><Badges s={s} big /></div>
          <div className="muted">@{p.username}{p.school ? ` · ${p.school}` : ''}</div>
        </div>
        {id === user.$id && <button className="btn" style={{ marginBottom: 10 }} onClick={() => go('settings')}><Icon n="edit" />Edit profile</button>}
      </div>
      <div className="grid g3" style={{ marginTop: 20 }}>
        <div className="sheet" style={{ gridColumn: 'span 2' }}>
          {p.bio ? <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{p.bio}</p> : <p className="muted" style={{ margin: 0 }}>No bio yet.</p>}
          {p.subjects && <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>{p.subjects.split(',').filter(Boolean).map((x) => <span key={x} className="hl bold small" style={{ background: subjectColor(x.trim()) }}>{x.trim()}</span>)}</div>}
        </div>
        <div className="sheet col" style={{ gap: 8, background: '#FFFBD6' }}>
          {s?.verified && <div className="row small"><Badges s={{ verified: true }} /> Teacher Verified</div>}
          {s?.goplus && <div className="row small"><Badges s={{ goplus: true }} /> Rosett Go+ member</div>}
          <div className="small muted">{res.length} resources · {books.length} books{avg ? ` · ★ ${avg.toFixed(1)} avg` : ''}</div>
          <div className="small muted">Joined {fmtDate(p.$createdAt)}</div>
        </div>
      </div>
      {!!books.length && <><div className="sectionhead"><h2>Their bookshelf</h2></div><div className="shelf">{books.map((b) => <Spine key={b.$id} b={b} />)}</div></>}
      <div className="sectionhead"><h2>Resources</h2></div>
      {res.length ? <div className="cards">{res.map((r) => <ResourceCard key={r.$id} r={r} people={people} status />)}</div> : <div className="card"><Empty title="No public resources yet" /></div>}
    </>
  );
}
