import { useEffect, useRef, useState } from 'react';
import { listRows, getRow, Query, SUBJECTS, KINDS, LEVELS, api, nice, md, parse, upload, fmtSize, ago, createOwnRow, updateRow, deleteRow, schedule, isDue, retention, daysUntil, fileUrl } from '../lib.js';
import { useApp, useAsync, usePeople, go, Icon, ResourceCard, BookCard, Spinner, Empty, Modal } from '../ui.jsx';
import { QuizPlayer, FlashPlayer } from './Study.jsx';

/* ======================= My Resources ======================= */
export function Studio({ tab = 'resources' }) {
  const { user, standing } = useApp();
  const { data, loading, reload } = useAsync(async () => {
    const [res, books, sets, toAssess, mineAns] = await Promise.all([
      listRows('resources', [Query.equal('authorId', user.$id), Query.orderDesc('$updatedAt'), Query.limit(100)]),
      listRows('books', [Query.equal('authorId', user.$id), Query.limit(50)]),
      listRows('sets', [Query.equal('userId', user.$id), Query.orderDesc('$updatedAt'), Query.limit(100)]),
      listRows('answers', [Query.equal('authorId', user.$id), Query.orderDesc('$createdAt'), Query.limit(60)]),
      listRows('answers', [Query.equal('studentId', user.$id), Query.orderDesc('$createdAt'), Query.limit(30)]),
    ]);
    return { res, books, sets, toAssess, mineAns };
  }, [user.$id]);
  const people = usePeople([user.$id]);
  const pendingAssess = (data?.toAssess || []).filter((a) => a.status === 'submitted').length;
  const T = [['resources', 'Resources'], ['books', 'Books'], ['sets', 'Revision sets'], ['assess', `Assessments${pendingAssess ? ` · ${pendingAssess}` : ''}`]];

  return (
    <>
      <div className="row between wrap"><div className="pagetitle"><h1>My stuff</h1><span className="note">everything you’ve written</span></div>
        <div className="row"><button className="btn" onClick={() => go('set/new')}><Icon n="cards" />Revision set</button><button className="btn" onClick={() => go('book/new')}><Icon n="book" />Book</button><button className="btn brand" onClick={() => go('edit/new')}><Icon n="plus" />Resource</button></div></div>
      <div className="row wrap" style={{ marginTop: 18, gap: 18, padding: '12px 16px', borderLeft: `5px solid ${standing?.goplus ? '#12A36D' : 'var(--ink)'}`, background: standing?.goplus ? '#E3F8EE' : '#fff' }}>
        <div style={{ flex: 1, minWidth: 220 }}><b>{standing?.goplus ? 'Go+ priority review: 1–3 days' : 'Standard review: 4–7 days'}</b>
          <div className="small muted">{standing?.owner ? 'As owner, your resources publish instantly.' : standing?.goplus ? 'You can queue up to 60 resources for review.' : 'Up to 5 resources in review at once. Go+ members are reviewed in 1–3 days and can queue 60.'}</div></div>
        {!standing?.goplus && <button className="btn sm" onClick={() => go('settings/plan')}>See Go+</button>}
      </div>
      <div className="tabs" style={{ margin: '26px 0 22px' }}>{T.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => go(`studio/${k}`)}>{l}</button>)}</div>
      {loading ? <Spinner /> : <>
        {tab === 'resources' && (data.res.length ? <div className="cards">{data.res.map((r) => <ResourceCard key={r.$id} r={r} people={people} status />)}</div>
          : <div className="card"><Empty icon="layers" title="Share what you know" action={<button className="btn brand" onClick={() => go('edit/new')}>Create your first resource</button>}>Write methods, formula sheets with word equations, upload slides & documents, and add quizzes.</Empty></div>)}
        {tab === 'books' && (data.books.length ? <div className="cards">{data.books.map((b) => <BookCard key={b.$id} b={b} people={people} />)}</div>
          : <div className="card"><Empty icon="book" title="List a book" action={<button className="btn brand" onClick={() => go('book/new')}>Add a book</button>}>Add one textbook, split it into units, and attach many resources to each unit.</Empty></div>)}
        {tab === 'sets' && (data.sets.length ? <div className="cards">{data.sets.map((s) => { const c = parse(s.cards); const d = c.filter(isDue).length; const left = daysUntil(s.examDate); return (
          <div key={s.$id} className="indexcard" onClick={() => go(`study/${s.$id}`)}>
            <div className="row between"><span className="small bold muted">{s.subject || 'Revision'}</span>{left !== null && left >= 0 && <span className="redpen" style={{ fontSize: 16 }}>{left}d to exam</span>}</div>
            <h3>{s.title}</h3><span className="small muted">{c.length} cards · {parse(s.questions).length} questions · {d} due</span>
            <div className="pencilbar"><i style={{ width: `${retention(c)}%` }} /></div>
          </div>); })}</div>
          : <div className="card"><Empty icon="cards" title="Make your own revision" action={<button className="btn brand" onClick={() => go('set/new')}>New revision set</button>}>Private flashcards and questions. Only you can see them.</Empty></div>)}
        {tab === 'assess' && <Assess list={data.toAssess} mine={data.mineAns} reload={reload} />}
      </>}
    </>
  );
}

function Assess({ list, mine, reload }) {
  const { notify } = useApp();
  const [open, setOpen] = useState(null);
  return <>
    <h3 style={{ marginBottom: 10 }}>Answers to mark</h3>
    {!list.length ? <div className="card"><Empty icon="pen" title="No answers yet">When students submit written answers to your questions, you’ll assess them here.</Empty></div>
      : <div className="card">{list.map((a) => <div key={a.$id} className="listrow" onClick={() => setOpen({ ...a })}>
        <span className={`tag ${a.status === 'assessed' ? 'green' : 'gold'}`}>{a.status === 'assessed' ? `${a.score}/${a.maxScore}` : 'To mark'}</span>
        <div style={{ flex: 1, minWidth: 0 }}><b>{a.studentName}</b> <span className="small muted">on {a.resourceTitle}</span><div className="small muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.question}</div></div>
        <span className="tiny muted">{ago(a.$createdAt)}</span></div>)}</div>}
    <h3 style={{ margin: '26px 0 10px' }}>My submitted answers</h3>
    {!mine.length ? <p className="small muted">Answers you submit on quizzes appear here with the teacher’s feedback.</p>
      : <div className="card">{mine.map((a) => <div key={a.$id} className="listrow" onClick={() => setOpen({ ...a, readonly: true })}>
        <span className={`tag ${a.status === 'assessed' ? 'green' : ''}`}>{a.status === 'assessed' ? `${a.score}/${a.maxScore}` : 'Waiting'}</span>
        <b style={{ flex: 1 }}>{a.resourceTitle}</b><span className="tiny muted">{ago(a.$createdAt)}</span></div>)}</div>}
    {open && <Modal onClose={() => setOpen(null)}>
      <span className="tag brand">{open.resourceTitle}</span>
      <h3 style={{ margin: '12px 0 6px' }}>{open.question}</h3>
      <div className="msg" style={{ margin: '10px 0' }}>{open.answer}</div>
      {open.readonly ? <>{open.status === 'assessed' ? <div className="explain"><b>{open.score}/{open.maxScore}</b> — {open.feedback || 'No written feedback.'}</div> : <p className="small muted">Not marked yet.</p>}</>
        : <>
          <div className="field"><label>Score (out of {open.maxScore})</label><input className="input" type="number" min={0} max={open.maxScore} value={open.score} onChange={(e) => setOpen({ ...open, score: e.target.value })} /></div>
          <div className="field"><label>Feedback</label><textarea className="input" maxLength={3000} value={open.feedback} onChange={(e) => setOpen({ ...open, feedback: e.target.value })} placeholder="What was good, what was missing, how to improve." /></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn primary" onClick={async () => { try { await api('assess', { id: open.$id, score: open.score, feedback: open.feedback }); notify('Assessment sent ✓'); setOpen(null); reload(); } catch (e) { notify(nice(e), true); } }}>Send assessment</button></div>
        </>}
    </Modal>}
  </>;
}

/* ======================= Shared editors ======================= */
export function QuestionsEditor({ value, onChange }) {
  const set = (i, q) => onChange(value.map((x, k) => (k === i ? q : x)));
  return <div>
    {value.map((q, i) => <div key={i} className="qblock">
      <div className="row between" style={{ marginBottom: 10 }}><span className="tag">{q.type === 'written' ? 'Written answer' : 'Multiple choice'} · Q{i + 1}</span>
        <button type="button" className="btn sm ghost danger" onClick={() => onChange(value.filter((_, k) => k !== i))}><Icon n="trash" /></button></div>
      <textarea className="input" style={{ minHeight: 70 }} placeholder="Question" value={q.q} onChange={(e) => set(i, { ...q, q: e.target.value })} />
      {q.type !== 'written' ? <div style={{ marginTop: 10 }}>
        {q.options.map((o, k) => <div key={k} className="row" style={{ marginBottom: 8 }}>
          <button type="button" title="Mark as correct" className={`iconbtn`} style={q.answer === k ? { background: 'var(--green)', color: '#fff', borderColor: 'var(--green)' } : null} onClick={() => set(i, { ...q, answer: k })}><Icon n="check" /></button>
          <input className="input" placeholder={`Option ${'ABCDEF'[k]}`} value={o} onChange={(e) => set(i, { ...q, options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} />
          {q.options.length > 2 && <button type="button" className="iconbtn" onClick={() => set(i, { ...q, options: q.options.filter((_, j) => j !== k), answer: q.answer >= k && q.answer > 0 ? q.answer - 1 : q.answer })}><Icon n="x" /></button>}
        </div>)}
        {q.options.length < 6 && <button type="button" className="btn sm ghost" onClick={() => set(i, { ...q, options: [...q.options, ''] })}><Icon n="plus" />Option</button>}
        <input className="input" style={{ marginTop: 8 }} placeholder="Explanation shown after answering (why it’s right)" value={q.explain || ''} onChange={(e) => set(i, { ...q, explain: e.target.value })} />
      </div> : <div style={{ marginTop: 10 }}>
        <textarea className="input" style={{ minHeight: 80 }} placeholder="Model answer / mark scheme" value={q.model || ''} onChange={(e) => set(i, { ...q, model: e.target.value })} />
        <div className="row" style={{ marginTop: 8 }}><label className="small">Marks</label><input className="input" type="number" min={1} max={50} style={{ width: 90 }} value={q.marks || 5} onChange={(e) => set(i, { ...q, marks: +e.target.value })} /></div>
      </div>}
    </div>)}
    <div className="row"><button type="button" className="btn sm" onClick={() => onChange([...value, { type: 'mcq', q: '', options: ['', '', '', ''], answer: 0, explain: '' }])}><Icon n="quiz" />Multiple choice</button>
      <button type="button" className="btn sm" onClick={() => onChange([...value, { type: 'written', q: '', model: '', marks: 5 }])}><Icon n="pen" />Written question</button></div>
  </div>;
}

export function CardsEditor({ value, onChange }) {
  const [bulk, setBulk] = useState(false);
  const [text, setText] = useState('');
  return <div>
    {value.map((c, i) => <div key={i} className="row top" style={{ marginBottom: 8 }}>
      <span className="tag" style={{ marginTop: 12 }}>{i + 1}</span>
      <textarea className="input" style={{ minHeight: 52 }} placeholder="Front — term or question" value={c.f} onChange={(e) => onChange(value.map((x, k) => (k === i ? { ...x, f: e.target.value } : x)))} />
      <textarea className="input" style={{ minHeight: 52 }} placeholder="Back — definition or answer" value={c.b} onChange={(e) => onChange(value.map((x, k) => (k === i ? { ...x, b: e.target.value } : x)))} />
      <button type="button" className="iconbtn" style={{ marginTop: 4 }} onClick={() => onChange(value.filter((_, k) => k !== i))}><Icon n="x" /></button>
    </div>)}
    <div className="row"><button type="button" className="btn sm" onClick={() => onChange([...value, { f: '', b: '' }])}><Icon n="plus" />Card</button>
      <button type="button" className="btn sm ghost" onClick={() => setBulk(!bulk)}>Paste many</button></div>
    {bulk && <div style={{ marginTop: 10 }}><textarea className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={'One card per line:  front - back\nPhotosynthesis - Plants turning light into chemical energy'} />
      <button type="button" className="btn sm primary" style={{ marginTop: 8 }} onClick={() => { const add = text.split('\n').map((l) => l.split(/\s+[-–:|]\s+|\t/)).filter((p) => p.length >= 2).map(([f, ...b]) => ({ f: f.trim(), b: b.join(' - ').trim() })); onChange([...value, ...add]); setText(''); setBulk(false); }}>Add cards</button></div>}
  </div>;
}

function FileDrop({ onFiles, accept, label = 'Drop files here or click to upload', hint }) {
  const ref = useRef(); const [over, setOver] = useState(false);
  return <div className={`drop ${over ? 'over' : ''}`} onClick={() => ref.current.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]); }}>
    <Icon n="upload" width="26" height="26" /><div className="bold" style={{ marginTop: 6 }}>{label}</div>{hint && <div className="tiny">{hint}</div>}
    <input ref={ref} type="file" hidden multiple accept={accept} onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
  </div>;
}

/* ======================= Resource editor ======================= */
const blank = { title: '', summary: '', subject: 'Mathematics', level: 'High school', kind: 'notes', body: '', formulas: [], files: [], questions: [], cards: [], bookId: '', unit: 0, unitTitle: '' };
export function Editor({ id, preset }) {
  const { user, standing, notify } = useApp();
  const [d, setD] = useState(null);
  const [books, setBooks] = useState([]);
  const [step, setStep] = useState('content');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    listRows('books', [Query.equal('authorId', user.$id), Query.limit(50)]).then(setBooks).catch(() => {});
    if (!id) { setD({ ...blank, bookId: preset || '', kind: preset ? 'book-unit' : 'notes', unit: preset ? 1 : 0 }); return; }
    getRow('resources', id).then((r) => setD({ ...r, id: r.$id, formulas: parse(r.formulas), files: parse(r.files), questions: parse(r.questions), cards: parse(r.cards) })).catch(() => setErr('Could not load this resource.'));
  }, [id]); // eslint-disable-line
  if (!d) return err ? <div className="err">{err}</div> : <Spinner />;
  const set = (k) => (e) => setD({ ...d, [k]: e?.target ? e.target.value : e });
  const book = books.find((b) => b.$id === d.bookId);
  const units = book ? parse(book.units) : [];

  async function addFiles(list) {
    setUploading((n) => n + list.length);
    for (const f of list) {
      try { const up = await upload(f, user.$id); setD((x) => ({ ...x, files: [...x.files, up] })); } catch (e) { notify(nice(e), true); }
      setUploading((n) => n - 1);
    }
  }
  async function save() {
    setErr(''); setBusy(true);
    try {
      const { row } = await api('saveResource', { data: { ...d, unitTitle: units.find((u) => u.n === +d.unit)?.title || '' } });
      notify(row.status === 'approved' ? 'Published ✓' : `Submitted for review — expected by ${new Date(row.reviewDue).toLocaleDateString()}`);
      go(`r/${row.$id}`);
    } catch (e) { setErr(nice(e)); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    setBusy(false);
  }
  const S = [['content', 'Content'], ['formulas', `Formulas${d.formulas.length ? ` · ${d.formulas.length}` : ''}`], ['files', `Files${d.files.length ? ` · ${d.files.length}` : ''}`], ['questions', `Questions${d.questions.length ? ` · ${d.questions.length}` : ''}`], ['cards', `Flashcards${d.cards.length ? ` · ${d.cards.length}` : ''}`]];

  return (
    <>
      <div className="row between wrap" style={{ marginBottom: 16 }}>
        <div><button className="btn ghost sm" onClick={() => history.back()}><Icon n="arrowL" />Back</button><h1 style={{ marginTop: 6 }}>{id ? 'Edit this page' : 'Write a new page'}</h1></div>
        <div className="row"><span className="small muted">{standing?.owner ? 'Publishes instantly' : standing?.goplus ? 'Go+ review: 1–3 days' : 'Review: 4–7 days'}</span>
          <button className="btn brand" disabled={busy || uploading > 0} onClick={save}>{busy ? 'Saving…' : uploading ? 'Uploading…' : standing?.owner ? 'Publish' : 'Submit for review'}</button></div>
      </div>
      {err && <div className="err">{err}</div>}
      <div className="tabs" style={{ marginBottom: 18 }}>{S.map(([k, l]) => <button key={k} className={step === k ? 'on' : ''} onClick={() => setStep(k)}>{l}</button>)}</div>

      {step === 'content' && <div className="card pad">
        <div className="field"><label>Title</label><input className="input" maxLength={160} value={d.title} onChange={set('title')} placeholder="e.g. Quadratic equations — every method explained" /></div>
        <div className="field"><label>Short summary</label><input className="input" maxLength={500} value={d.summary} onChange={set('summary')} placeholder="What will a student understand after this?" /></div>
        <div className="grid g3">
          <div className="field"><label>Subject</label><select className="input" value={d.subject} onChange={set('subject')}>{SUBJECTS.map((s) => <option key={s}>{s}</option>)}</select></div>
          <div className="field"><label>Level</label><select className="input" value={d.level} onChange={set('level')}>{LEVELS.map((s) => <option key={s}>{s}</option>)}</select></div>
          <div className="field"><label>Type</label><select className="input" value={d.kind} onChange={set('kind')}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        </div>
        <div className="grid g2">
          <div className="field"><label>Part of a book? (optional)</label><select className="input" value={d.bookId} onChange={(e) => setD({ ...d, bookId: e.target.value, unit: e.target.value ? 1 : 0 })}><option value="">— Not part of a book —</option>{books.map((b) => <option key={b.$id} value={b.$id}>{b.title}</option>)}</select>
            {!books.length && <small><a href="#/book/new">List a book</a> to organise resources by unit.</small>}</div>
          {book && <div className="field"><label>Unit</label><select className="input" value={d.unit} onChange={set('unit')}>{units.map((u) => <option key={u.n} value={u.n}>Unit {u.n}: {u.title}</option>)}</select></div>}
        </div>
        <div className="field"><label className="row between"><span>Explanation, methods & notes</span><button type="button" className="btn sm ghost" onClick={() => setPreview(!preview)}><Icon n="eye" />{preview ? 'Hide preview' : 'Preview'}</button></label>
          <div className={preview ? 'split' : ''}>
            <textarea className="input" style={{ minHeight: 340, fontFamily: 'ui-monospace,monospace', fontSize: 14 }} value={d.body} onChange={set('body')} placeholder={'## Method 1 — Factorising\nWrite the steps clearly…\n\n- **Bold** key words, ==highlight== what matters\n- Powers: x^2, x^{n+1} · Subscripts: H_{2}O\n\n!tip Always check your answer by substituting back in.\n!key Discriminant: b^2 − 4ac'} />
            {preview && <div className="preview prose" dangerouslySetInnerHTML={{ __html: md(d.body) || '<p class="muted">Nothing to preview yet.</p>' }} />}
          </div>
          <small>Formatting: ## heading, **bold**, ==highlight==, - lists, x^2, H_&#123;2&#125;O, !tip / !key / !warn boxes, ``` code ```.</small></div>
      </div>}

      {step === 'formulas' && <div className="card pad">
        <p className="muted small" style={{ marginTop: 0 }}>Add each formula with its word equation so students understand what every symbol means.</p>
        {d.formulas.map((f, i) => <div key={i} className="qblock grid g3" style={{ alignItems: 'start' }}>
          <input className="input" placeholder="Name — e.g. Newton’s 2nd law" value={f.name} onChange={(e) => set('formulas')(d.formulas.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} />
          <input className="input" placeholder="F = ma   (x^2, v_{0})" style={{ fontFamily: 'Cambria Math,Georgia,serif', fontSize: 17 }} value={f.expr} onChange={(e) => set('formulas')(d.formulas.map((x, k) => (k === i ? { ...x, expr: e.target.value } : x)))} />
          <div className="row"><input className="input" placeholder="force = mass × acceleration" value={f.words} onChange={(e) => set('formulas')(d.formulas.map((x, k) => (k === i ? { ...x, words: e.target.value } : x)))} /><button type="button" className="iconbtn" onClick={() => set('formulas')(d.formulas.filter((_, k) => k !== i))}><Icon n="x" /></button></div>
        </div>)}
        <button className="btn sm" onClick={() => set('formulas')([...d.formulas, { name: '', expr: '', words: '' }])}><Icon n="sigma" />Add formula</button>
      </div>}

      {step === 'files' && <div className="card pad">
        <FileDrop onFiles={addFiles} accept=".pdf,.ppt,.pptx,.key,.odp,.doc,.docx,.odt,.txt,.png,.jpg,.jpeg,.webp,.epub,.xls,.xlsx,.csv" label="Upload presentations, documents, worksheets or a book" hint="PDF, PowerPoint, Word, images, EPUB · up to 30 MB each · scanned for viruses" />
        {uploading > 0 && <div className="row small" style={{ marginTop: 12 }}><span className="spinner" style={{ width: 16, height: 16 }} />Uploading {uploading} file{uploading > 1 ? 's' : ''}…</div>}
        <div className="col" style={{ gap: 8, marginTop: 14 }}>{d.files.map((f) => <div key={f.id} className="filerow"><span className="fi">{f.name.split('.').pop().slice(0, 4).toUpperCase()}</span><div style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</b><span className="tiny muted">{fmtSize(f.size)}</span></div>
          <button className="iconbtn" onClick={() => set('files')(d.files.filter((x) => x.id !== f.id))}><Icon n="x" /></button></div>)}</div>
      </div>}

      {step === 'questions' && <div className="card pad"><p className="muted small" style={{ marginTop: 0 }}>Multiple choice is marked instantly. Written questions are sent to you to assess — students learn most from explaining.</p><QuestionsEditor value={d.questions} onChange={set('questions')} /></div>}
      {step === 'cards' && <div className="card pad"><p className="muted small" style={{ marginTop: 0 }}>Students can add these to their revision with one tap — they’ll be scheduled before their exam.</p><CardsEditor value={d.cards} onChange={set('cards')} /></div>}

      <div className="row wrap" style={{ marginTop: 18, gap: 14, padding: '12px 16px', border: '2px dashed var(--line)' }}>
        <Icon n="lock" /><div style={{ flex: 1 }}><b>Price</b><div className="small muted">Selling resources is coming soon. For now every resource is free.</div></div>
        <input className="input" disabled value="Free" style={{ width: 120 }} />
      </div>
    </>
  );
}

/* ======================= Book editor ======================= */
export function BookEditor({ id }) {
  const { user, notify } = useApp();
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!id) { setD({ title: '', description: '', subject: 'Mathematics', level: 'High school', coverId: '', units: [{ title: '' }], bookFile: null }); return; }
    getRow('books', id).then((b) => setD({ ...b, id: b.$id, units: parse(b.units), bookFile: parse(b.bookFile, null) }));
  }, [id]);
  if (!d) return <Spinner />;
  const set = (k) => (e) => setD({ ...d, [k]: e?.target ? e.target.value : e });
  async function save() {
    setBusy(true); setErr('');
    try { const { row } = await api('saveBook', { data: d }); notify(row.status === 'approved' ? 'Book published ✓' : 'Book submitted for review'); go(`b/${row.$id}`); } catch (e) { setErr(nice(e)); }
    setBusy(false);
  }
  return <>
    <button className="btn ghost sm" onClick={() => history.back()}><Icon n="arrowL" />Back</button>
    <div className="row between" style={{ margin: '6px 0 16px' }}><h1>{id ? 'Edit book' : 'List a book'}</h1>
      <div className="row">{id && <button className="btn danger" onClick={async () => { if (confirm('Delete this book? Its unit resources stay, unlinked.')) { await api('deleteBook', { id }); go('studio/books'); } }}><Icon n="trash" /></button>}<button className="btn brand" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save book'}</button></div></div>
    {err && <div className="err">{err}</div>}
    <div className="grid g3">
      <div className="card pad col" style={{ alignItems: 'center' }}>
        {d.coverId ? <img className="cover" style={{ width: 150, height: 204 }} src={fileUrl(d.coverId)} alt="" /> : <div className="cover" style={{ width: 150, height: 204, fontSize: 16 }}>{d.title || 'Cover'}</div>}
        <label className="btn sm"><Icon n="upload" />Upload cover<input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const f = e.target.files[0]; if (f) { try { const up = await upload(f, user.$id); setD((x) => ({ ...x, coverId: up.id })); } catch (e2) { notify(nice(e2), true); } } }} /></label>
        <hr className="div" style={{ width: '100%' }} />
        <b className="small">The book itself (optional)</b>
        {d.bookFile ? <div className="filerow" style={{ width: '100%' }}><span className="fi">PDF</span><span className="small" style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.bookFile.name}</span><button className="iconbtn" onClick={() => setD({ ...d, bookFile: null })}><Icon n="x" /></button></div>
          : <label className="btn sm"><Icon n="upload" />Upload PDF / EPUB<input type="file" hidden accept=".pdf,.epub" onChange={async (e) => { const f = e.target.files[0]; if (f) { try { const up = await upload(f, user.$id); setD((x) => ({ ...x, bookFile: up })); } catch (e2) { notify(nice(e2), true); } } }} /></label>}
        <small className="muted tiny" style={{ textAlign: 'center' }}>Only upload books you have the right to share.</small>
      </div>
      <div className="card pad" style={{ gridColumn: 'span 2' }}>
        <div className="field"><label>Title</label><input className="input" maxLength={160} value={d.title} onChange={set('title')} placeholder="e.g. Cambridge IGCSE Physics" /></div>
        <div className="grid g2"><div className="field"><label>Subject</label><select className="input" value={d.subject} onChange={set('subject')}>{SUBJECTS.map((s) => <option key={s}>{s}</option>)}</select></div>
          <div className="field"><label>Level</label><select className="input" value={d.level} onChange={set('level')}>{LEVELS.map((s) => <option key={s}>{s}</option>)}</select></div></div>
        <div className="field"><label>Description</label><textarea className="input" maxLength={3000} value={d.description} onChange={set('description')} /></div>
        <label className="small bold" style={{ color: 'var(--ink2)' }}>Units</label>
        {d.units.map((u, i) => <div key={i} className="row" style={{ margin: '8px 0' }}><span className="tag">Unit {i + 1}</span><input className="input" value={u.title} placeholder="Unit title" onChange={(e) => set('units')(d.units.map((x, k) => (k === i ? { title: e.target.value } : x)))} />
          <button className="iconbtn" onClick={() => set('units')(d.units.filter((_, k) => k !== i))}><Icon n="x" /></button></div>)}
        <button className="btn sm" onClick={() => set('units')([...d.units, { title: '' }])}><Icon n="plus" />Add unit</button>
      </div>
    </div>
  </>;
}

/* ======================= Revision sets ======================= */
export function SetEditor({ id }) {
  const { user, notify } = useApp();
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!id) { setD({ title: '', subject: '', examDate: '', cards: [{ f: '', b: '' }], questions: [] }); return; }
    getRow('sets', id).then((s) => setD({ ...s, cards: parse(s.cards), questions: parse(s.questions), examDate: s.examDate ? s.examDate.slice(0, 10) : '' }));
  }, [id]);
  if (!d) return <Spinner />;
  async function save() {
    if (!d.title.trim()) return notify('Give your set a title', true);
    setBusy(true);
    const data = { userId: user.$id, title: d.title.slice(0, 120), subject: d.subject.slice(0, 60), examDate: d.examDate ? new Date(d.examDate + 'T09:00:00').toISOString() : null,
      cards: JSON.stringify(d.cards.filter((c) => c.f?.trim() && c.b?.trim()).slice(0, 500)), questions: JSON.stringify(d.questions.filter((q) => q.q?.trim()).slice(0, 100)) };
    try { const row = id ? await updateRow('sets', id, data) : await createOwnRow('sets', { ...data, sourceId: '' }, user.$id); notify('Saved ✓'); go(`study/${row.$id}`); } catch (e) { notify(nice(e), true); }
    setBusy(false);
  }
  return <>
    <button className="btn ghost sm" onClick={() => history.back()}><Icon n="arrowL" />Back</button>
    <div className="row between" style={{ margin: '6px 0 16px' }}><h1>{id ? 'Edit revision set' : 'New revision set'}</h1>
      <div className="row">{id && <button className="btn danger" onClick={async () => { if (confirm('Delete this set?')) { await deleteRow('sets', id); go('studio/sets'); } }}><Icon n="trash" /></button>}<button className="btn brand" disabled={busy} onClick={save}>Save</button></div></div>
    <div className="card pad"><div className="grid g3">
      <div className="field"><label>Title</label><input className="input" value={d.title} maxLength={120} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="Biology — Cells" /></div>
      <div className="field"><label>Subject</label><input className="input" value={d.subject} maxLength={60} onChange={(e) => setD({ ...d, subject: e.target.value })} placeholder="Biology" /></div>
      <div className="field"><label>Exam date</label><input className="input" type="date" value={d.examDate} onChange={(e) => setD({ ...d, examDate: e.target.value })} /><small>We’ll squeeze your reviews so every card is seen again before this day.</small></div>
    </div></div>
    <div className="sectionhead"><h2>Flashcards</h2></div><div className="card pad"><CardsEditor value={d.cards} onChange={(cards) => setD({ ...d, cards })} /></div>
    <div className="sectionhead"><h2>Practice questions</h2></div><div className="card pad"><QuestionsEditor value={d.questions} onChange={(questions) => setD({ ...d, questions })} /></div>
  </>;
}

export function StudySet({ id, mode }) {
  const { user } = useApp();
  const { data: s, loading, reload } = useAsync(() => getRow('sets', id), [id]);
  if (loading) return <Spinner />;
  if (!s) return <Empty title="Set not found" />;
  const cards = parse(s.cards); const questions = parse(s.questions);
  const due = cards.map((c, i) => ({ ...c, _i: i })).filter(isDue);
  const left = daysUntil(s.examDate);
  const live = cards.slice();
  async function grade(c, ok) {
    live[c._i] = schedule(live[c._i], ok, s.examDate);
    await updateRow('sets', id, { cards: JSON.stringify(live) }).catch(() => {});
  }
  const boxes = [0, 1, 2, 3, 4, 5].map((b) => cards.filter((c) => (c.box || 0) === b).length);
  return <>
    <button className="btn ghost sm" onClick={() => go('studio/sets')}><Icon n="arrowL" />My sets</button>
    <div className="row between wrap" style={{ margin: '6px 0 16px' }}>
      <div><h1>{s.title}</h1><div className="row small muted" style={{ marginTop: 4 }}>{cards.length} cards · {questions.length} questions{left !== null && left >= 0 && <span className="tag gold"><Icon n="clock" width="12" height="12" />{left === 0 ? 'Exam today — you’ve got this' : `${left} days to exam`}</span>}</div></div>
      <button className="btn" onClick={() => go(`set/${id}`)}><Icon n="edit" />Edit</button>
    </div>
    {!mode && <>
      <div className="grid g3">
        <div className="indexcard" style={{ cursor: 'default' }}><h3>Smart review</h3><p className="small muted" style={{ margin: 0 }}>{due.length ? `${due.length} cards are due. Missed cards return tomorrow; known ones fade out.` : 'All caught up! Come back tomorrow.'}</p><button className="btn primary" disabled={!due.length} onClick={() => go(`study/${id}/cards`)}>Review {due.length}</button></div>
        <div className="indexcard" style={{ cursor: 'default' }}><h3>Review all cards</h3><p className="small muted" style={{ margin: 0 }}>Go through every card, ignoring the schedule.</p><button className="btn" disabled={!cards.length} onClick={() => go(`study/${id}/all`)}>Start</button></div>
        <div className="indexcard" style={{ cursor: 'default' }}><h3>Practice test</h3><p className="small muted" style={{ margin: 0 }}>{questions.length ? `${questions.length} questions, with explanations.` : 'Add questions to this set to practise.'}</p><button className="btn" disabled={!questions.length} onClick={() => go(`study/${id}/quiz`)}>Start test</button></div>
      </div>
      <div className="sectionhead"><h2>How well it’s sticking</h2><span className="redpen" style={{ fontSize: 24 }}>{retention(cards)}%</span></div>
      <div className="sheet"><div className="row" style={{ alignItems: 'flex-end', gap: 10, height: 130 }}>
        {boxes.map((n, b) => <div key={b} className="col" style={{ flex: 1, alignItems: 'center', gap: 6 }}><span className="tiny bold">{n}</span>
          <div style={{ width: '100%', height: `${Math.max(4, (n / Math.max(1, cards.length)) * 90)}px`, borderRadius: 8, background: ['#DDE3EE', '#FFB4A8', '#FFC98B', '#F7EA48', '#B6F09C', '#7FE5BE'][b], border: '2px solid var(--text)', borderBottom: 0 }} />
          <span className="hand" style={{ fontSize: 15 }}>{['new', 'learning', 'shaky', 'okay', 'good', 'got it'][b]}</span></div>)}
      </div></div>
    </>}
    {mode === 'cards' && <FlashPlayer cards={due} onGrade={grade} onDone={() => { reload(); go(`study/${id}`); }} />}
    {mode === 'all' && <FlashPlayer cards={cards.map((c, i) => ({ ...c, _i: i }))} onGrade={grade} onDone={() => { reload(); go(`study/${id}`); }} />}
    {mode === 'quiz' && <QuizPlayer questions={questions} onExit={() => go(`study/${id}`)} onFinish={(score, total) => total && createOwnRow('attempts', { userId: user.$id, refId: id, refType: 'set', refTitle: s.title.slice(0, 160), score, total }, user.$id).catch(() => {})} />}
  </>;
}
