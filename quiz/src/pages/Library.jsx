import { useEffect, useState } from 'react';
import { supabase, rpc, go, THEMES, fmt, nice } from '../lib.js';
import { useApp, TopBar, Spinner } from '../ui.jsx';

export default function Library({ tab = 'mine' }) {
  const { notify, user } = useApp();
  const [mine, setMine] = useState(null);
  const [pub, setPub] = useState(null);
  const [q, setQ] = useState('');
  const [games, setGames] = useState([]);
  const loadMine = () => supabase.from('quizzes').select('id,title,description,theme,emoji,visibility,plays,updated_at,questions').order('updated_at', { ascending: false }).limit(300)
    .then(({ data, error }) => { if (error) notify(nice(error), true); setMine(data || []); });
  useEffect(() => { loadMine(); }, []);
  useEffect(() => {
    supabase.from('games').select('id,pin,mode,created_at,ended_at').is('ended_at', null).order('created_at', { ascending: false }).limit(5).then(({ data }) => setGames(data || []));
  }, []);
  useEffect(() => {
    if (tab !== 'discover') return;
    const t = setTimeout(() => rpc('quiz_library', { search: q, lim: 60 }).then(setPub).catch((e) => { notify(e.message, true); setPub([]); }), 250);
    return () => clearTimeout(t);
  }, [tab, q]);

  async function remove(quiz) {
    if (!confirm(`Delete “${quiz.title}”? This can’t be undone.`)) return;
    const { error } = await supabase.from('quizzes').delete().eq('id', quiz.id);
    if (error) notify(nice(error), true); else { notify('Quiz deleted'); loadMine(); }
  }
  async function duplicate(id) {
    try { const nid = await rpc('quiz_copy', { quiz: id }); notify('Copied to your quizzes ✓'); go(`edit/${nid}`); } catch (e) { notify(e.message, true); }
  }
  const first = (user?.user_metadata?.name || user?.email || '').split(/[ @]/)[0];

  return (
    <div className="page">
      <TopBar />
      <div className="wrap">
        <div className="pagehead">
          <div><h1>{tab === 'discover' ? 'Discover quizzes' : `Hey ${first} 👋`}</h1><p className="muted">{tab === 'discover' ? 'Host any public quiz, or copy it and make it your own.' : 'Make a quiz, then host it live in any of the five game modes.'}</p></div>
          <button className="btn primary big" onClick={() => go('edit/new')}>＋ New quiz</button>
        </div>
        {!!games.length && <div className="resume">
          <b>Live games still open:</b>
          {games.map((g) => <a key={g.id} className="btn sm" href={`#/live/${g.id}`}>PIN {g.pin} · resume</a>)}
        </div>}
        <div className="seg">
          <a className={tab !== 'discover' ? 'on' : ''} href="#/library">My quizzes</a>
          <a className={tab === 'discover' ? 'on' : ''} href="#/library/discover">Discover</a>
        </div>

        {tab !== 'discover' ? (
          mine === null ? <Spinner /> : !mine.length ? (
            <div className="emptybox"><div className="big">🎲</div><h2>No quizzes yet</h2><p className="muted">Your first one takes two minutes. Or grab one from Discover.</p>
              <div className="row center"><button className="btn primary" onClick={() => go('edit/new')}>Create a quiz</button><a className="btn" href="#/library/discover">Browse Discover</a></div></div>
          ) : (
            <div className="qgrid">{mine.map((z) => (
              <div key={z.id} className="qcard" style={{ '--g1': THEMES[z.theme]?.[0], '--g2': THEMES[z.theme]?.[1] }}>
                <div className="qcover" onClick={() => go(`edit/${z.id}`)}><span>{z.emoji}</span><small>{z.questions.length} Qs</small>{z.visibility === 'public' && <em>Public</em>}</div>
                <div className="qbody"><b>{z.title}</b><span className="muted small">{fmt(z.plays)} plays · edited {new Date(z.updated_at).toLocaleDateString()}</span>
                  <div className="row qactions">
                    <button className="btn sm primary" disabled={!z.questions.length} onClick={() => go(`host/${z.id}`)}>▶ Host</button>
                    <button className="btn sm" onClick={() => go(`edit/${z.id}`)}>Edit</button>
                    <button className="btn sm ghost" title="Duplicate" onClick={() => duplicate(z.id)}>⧉</button>
                    <button className="btn sm ghost danger" title="Delete" onClick={() => remove(z)}>🗑</button>
                  </div></div>
              </div>))}</div>
          )
        ) : (
          <>
            <input className="input search" placeholder="Search public quizzes…" value={q} onChange={(e) => setQ(e.target.value)} />
            {pub === null ? <Spinner /> : !pub.length ? <div className="emptybox"><div className="big">🔍</div><h2>Nothing found</h2><p className="muted">Try another word — or make the first one and set it to Public.</p></div> : (
              <div className="qgrid">{pub.map((z) => (
                <div key={z.id} className="qcard" style={{ '--g1': THEMES[z.theme]?.[0], '--g2': THEMES[z.theme]?.[1] }}>
                  <div className="qcover" onClick={() => go(`host/${z.id}`)}><span>{z.emoji}</span><small>{z.count} Qs</small></div>
                  <div className="qbody"><b>{z.title}</b><span className="muted small">by {z.author || 'someone'}{z.verified ? ' ✔' : ''} · {fmt(z.plays)} plays</span>
                    {z.description && <p className="small muted clamp2">{z.description}</p>}
                    <div className="row qactions"><button className="btn sm primary" onClick={() => go(`host/${z.id}`)}>▶ Host</button><button className="btn sm" onClick={() => duplicate(z.id)}>Copy & edit</button></div></div>
                </div>))}</div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
