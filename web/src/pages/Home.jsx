import { listRows, countRows, Query, parse, isDue, retention, daysUntil, ago, mdInline } from '../lib.js';
import { useApp, useAsync, usePeople, go, Icon, ResourceCard, useCountUp } from '../ui.jsx';

const H = ({ t }) => <span dangerouslySetInnerHTML={{ __html: mdInline(t || '') }} />;

export default function Home() {
  const { user, profile, isOwner } = useApp();
  const saved = user.prefs?.saved || [];
  const { data, loading } = useAsync(async () => {
    const [sets, attempts, mine, fresh, savedRows, queue] = await Promise.all([
      listRows('sets', [Query.equal('userId', user.$id), Query.orderDesc('$updatedAt'), Query.limit(50)]),
      listRows('attempts', [Query.equal('userId', user.$id), Query.orderDesc('$createdAt'), Query.limit(6)]),
      listRows('resources', [Query.equal('authorId', user.$id), Query.notEqual('status', 'approved'), Query.limit(10)]),
      listRows('resources', [Query.equal('status', 'approved'), Query.orderDesc('$createdAt'), Query.limit(6)]),
      saved.length ? listRows('resources', [Query.equal('$id', saved.slice(-50)), Query.limit(50)]) : [],
      isOwner ? countRows('resources', [Query.equal('status', 'pending')]) : 0,
    ]);
    return { sets, attempts, mine, fresh, savedRows, queue };
  }, [user.$id]);
  const people = usePeople([...(data?.fresh || []), ...(data?.savedRows || [])].map((r) => r.authorId));

  const sets = data?.sets || [];
  const allCards = sets.flatMap((s) => parse(s.cards).map((c) => ({ ...c, set: s })));
  const due = allCards.filter(isDue);
  const nextExam = sets.filter((s) => s.examDate && daysUntil(s.examDate) >= 0).sort((a, b) => new Date(a.examDate) - new Date(b.examDate))[0];
  const strength = retention(allCards);
  const first = (profile?.name || 'there').split(' ')[0];
  const day = new Date().toLocaleDateString(undefined, { weekday: 'long' });
  const daysLeft = useCountUp(nextExam ? daysUntil(nextExam.examDate) : NaN);
  const strengthShown = useCountUp(loading ? NaN : strength);

  const note = loading ? '…'
    : due.length ? `hey ${first}, ${due.length} card${due.length > 1 ? 's are' : ' is'} waiting for you`
      : sets.length ? `nothing due, ${first}. go you.` : `hey ${first}, let’s start your first set`;

  return (
    <>
      {isOwner && data?.queue > 0 && <div className="memo">
        <b>Owner memo:</b><span>{data.queue} resource{data.queue > 1 ? 's are' : ' is'} waiting for your review.</span>
        <button className="btn sm danger" style={{ marginLeft: 'auto' }} onClick={() => go('settings/owner')}>Open review queue</button></div>}

      <div className="pagetitle"><h1>{day}’s page</h1><span className="note">{note}</span>
        <svg className="margindoodle" viewBox="0 0 60 60" aria-hidden="true"><path d="M30 6l6 15 16 1-12 10 4 16-14-9-14 9 4-16L8 22l16-1z" /></svg></div>

      <div className="homegrid">
        <div>
          {loading ? <div className="skel" style={{ height: 240, maxWidth: 460, margin: '18px 0' }} />
            : due.length ? (
              <button className="pile" onClick={() => go(`study/${due[0].set.$id}/cards`)} aria-label={`Review ${due.length} cards`}>
                <span className="ic" /><span className="ic" />
                <span className="ic">
                  <span className="front"><H t={due[0].f} /></span>
                  <span className="row between"><span className="hand" style={{ fontSize: 17 }}>from {due[0].set.title}</span><span className="btn sm primary" aria-hidden="true">Pick up the pile</span></span>
                </span>
                <span className="count">{due.length}</span>
              </button>
            ) : (
              <button className="pile" onClick={() => go('set/new')}>
                <span className="ic" /><span className="ic" />
                <span className="ic">
                  <span className="front">{sets.length ? 'All caught up. Make another set, or add cards from a resource.' : 'Write your first flashcards. In your own words, they stick.'}</span>
                  <span className="row"><span className="btn sm primary" aria-hidden="true"><Icon n="plus" />New revision set</span></span>
                </span>
              </button>
            )}
          <p className="small muted" style={{ maxWidth: '52ch', margin: 0 }}>Cards you get right come back later and later. Cards you miss come back tomorrow. With an exam date set, everything gets one more look before the day.</p>

          <div className="sectionhead"><h2>Your revision sets</h2><button className="btn sm ghost" onClick={() => go('studio/sets')}>See all</button></div>
          {loading ? <div className="skel" style={{ height: 150 }} /> : sets.length ? (
            <div className="cards" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(210px,1fr))' }}>
              {sets.slice(0, 6).map((s) => { const c = parse(s.cards); const d = c.filter(isDue).length; const left = daysUntil(s.examDate); return (
                <div key={s.$id} className="indexcard" onClick={() => go(`study/${s.$id}`)}>
                  <h3>{s.title}</h3>
                  <span className="small">{c.length} cards{d ? <> · <b style={{ color: 'var(--red)' }}>{d} due</b></> : ''}</span>
                  <div className="pencilbar" title={`Memory strength ${retention(c)}%`}><i style={{ width: `${retention(c)}%` }} /></div>
                  {left !== null && left >= 0 && <span className="redpen" style={{ fontSize: 17 }}>{left === 0 ? 'exam today!' : `exam in ${left} days`}</span>}
                </div>); })}
            </div>
          ) : <p className="hand" style={{ fontSize: 19 }}>No sets yet. The pile above is where they’ll show up.</p>}

          {!!data?.mine?.length && <>
            <div className="sectionhead"><h2>Waiting for a teacher’s check</h2></div>
            {data.mine.map((r) => <div key={r.$id} className="marked" onClick={() => go(r.status === 'rejected' ? `edit/${r.$id}` : `r/${r.$id}`)}>
              <span className="score" style={{ width: 'auto', padding: '0 10px', fontSize: 16 }}>{r.status === 'pending' ? 'in review' : 'fix me'}</span>
              <div style={{ flex: 1 }}><h4>{r.title}</h4><span className="small muted">{r.status === 'pending' ? `Expected by ${new Date(r.reviewDue).toLocaleDateString()}` : r.reviewNote || 'See the note on the resource'}</span></div>
            </div>)}
          </>}
        </div>

        <aside>
          <div className="calendar">
            <div className="rings2" />
            <div className="top">{nextExam ? 'Days until' : 'No exam yet'}</div>
            <div className="num">{nextExam ? daysLeft : '?'}</div>
            <div className="what">{nextExam ? nextExam.title : 'add an exam date to a revision set and the countdown starts here'}</div>
            <div className="torn" />
          </div>

          <div style={{ marginTop: 40 }}>
            <div className="row between"><b>Memory strength</b><span className="redpen" style={{ fontSize: 22 }}>{loading ? '' : `${strengthShown}%`}</span></div>
            <div className="pencilbar" style={{ marginTop: 6 }}><i className="grow" style={{ width: `${strength}%` }} /></div>
            <p className="tiny muted" style={{ margin: '6px 0 0' }}>How well your cards are sticking, across every set.</p>
          </div>

          <div className="sectionhead" style={{ marginTop: 34 }}><h2>Marked papers</h2></div>
          {data?.attempts?.length ? data.attempts.map((a) => { const pct = Math.round((a.score / Math.max(1, a.total)) * 100); return (
            <div key={a.$id} className="marked" onClick={() => go(a.refType === 'set' ? `study/${a.refId}/quiz` : `r/${a.refId}`)}>
              <span className="score">{a.score}/{a.total}</span>
              <div style={{ flex: 1, minWidth: 0 }}><h4 style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.refTitle}</h4><span className="hand" style={{ fontSize: 16, color: pct >= 70 ? '#0B7A52' : 'var(--red)' }}>{pct >= 80 ? 'excellent!' : pct >= 50 ? 'good, keep going' : 'try again tomorrow'}</span> <span className="tiny muted">{ago(a.$createdAt)}</span></div>
            </div>); }) : <p className="small muted">Quizzes you finish get marked here.</p>}
        </aside>
      </div>

      {!!data?.savedRows?.length && <>
        <div className="sectionhead"><h2>Saved for later</h2></div>
        <div className="cards">{data.savedRows.map((r) => <ResourceCard key={r.$id} r={r} people={people} />)}</div>
      </>}

      <div className="sectionhead"><h2>Just pinned up</h2><button className="btn sm ghost" onClick={() => go('discover')}>Browse everything</button></div>
      {loading ? <div className="skel" style={{ height: 200 }} />
        : data?.fresh?.length ? <div className="cards">{data.fresh.map((r) => <ResourceCard key={r.$id} r={r} people={people} />)}</div>
          : <div className="sheet tape" style={{ maxWidth: 520, transform: 'rotate(-.6deg)' }}>
            <h3>The board is empty.</h3><p className="small" style={{ margin: '6px 0 14px' }}>Be the first to pin up notes, a formula sheet or a quiz.</p>
            <button className="btn primary" onClick={() => go('edit/new')}>Write a resource</button></div>}
    </>
  );
}
