import { useEffect, useState } from 'react';
import { Plus, Play, Pencil, Copy, Trash2, Search, Radio } from 'lucide-react';
import { supabase, rpc, go, nice, MODES } from '../lib.js';
import { useApp, TopBar, Spinner } from '../ui.jsx';
import { QuizCard } from './Home.jsx';

export default function Library({ tab = 'mine' }) {
  const { notify, user } = useApp();
  const [mine, setMine] = useState(null);
  const [pub, setPub] = useState(null);
  const [q, setQ] = useState('');
  const [games, setGames] = useState([]);
  const loadMine = () => supabase.from('quizzes').select('id,title,description,theme,emoji,visibility,plays,updated_at,questions').order('updated_at', { ascending: false }).limit(300)
    .then(({ data, error }) => { if (error) notify(nice(error), true); setMine(data || []); });
  useEffect(() => { loadMine(); }, []); // eslint-disable-line
  useEffect(() => {
    supabase.from('games').select('id,pin,mode,created_at,ended_at').is('ended_at', null).order('created_at', { ascending: false }).limit(5).then(({ data }) => setGames(data || []));
  }, []);
  useEffect(() => {
    if (tab !== 'discover') return;
    const t = setTimeout(() => rpc('quiz_library', { search: q, lim: 60 }).then(setPub).catch((e) => { notify(e.message, true); setPub([]); }), 250);
    return () => clearTimeout(t);
  }, [tab, q]); // eslint-disable-line

  async function remove(quiz) {
    if (!confirm(`Delete "${quiz.title}"? This can't be undone.`)) return;
    const { error } = await supabase.from('quizzes').delete().eq('id', quiz.id);
    if (error) notify(nice(error), true); else { notify('Quiz deleted'); loadMine(); }
  }
  async function duplicate(id) {
    try { const nid = await rpc('quiz_copy', { quiz: id }); notify('Copied to your quizzes'); go(`edit/${nid}`); } catch (e) { notify(e.message, true); }
  }
  const first = (user?.user_metadata?.full_name || user?.user_metadata?.name || '').split(' ')[0];

  return (
    <div className="page">
      <TopBar />
      <div className="wrap">
        <div className="pagehead">
          <div><h1>{tab === 'discover' ? 'Discover' : first ? `${first}'s quizzes` : 'My quizzes'}</h1>
            <p>{tab === 'discover' ? 'Public quizzes from the Rosett community. Host one as it is, or copy it and edit.' : 'Create a quiz, then host it in any of the five game modes.'}</p></div>
          <button className="btn primary big" onClick={() => go('edit/new')}><Plus size={20} />New quiz</button>
        </div>
        {!!games.length && <div className="resume">
          <span className="live-dot"><Radio size={16} /> Live now</span>
          {games.map((g) => <a key={g.id} className="btn sm" href={`#/live/${g.id}`}>{MODES[g.mode]?.name} · PIN {g.pin}</a>)}
        </div>}
        <div className="tabs">
          <a className={tab !== 'discover' ? 'on' : ''} href="#/library">My quizzes</a>
          <a className={tab === 'discover' ? 'on' : ''} href="#/library/discover">Discover</a>
        </div>

        {tab !== 'discover' ? (
          mine === null ? <Spinner /> : !mine.length ? (
            <div className="emptybox"><h2>Make your first quiz</h2><p>It takes a couple of minutes. You can also start from one in Discover.</p>
              <div className="row center"><button className="btn primary" onClick={() => go('edit/new')}><Plus size={18} />Create a quiz</button><a className="btn" href="#/library/discover">Browse Discover</a></div></div>
          ) : (
            <div className="qgrid">
              <button className="qcard newcard" onClick={() => go('edit/new')}><Plus size={30} /><b>New quiz</b></button>
              {mine.map((z) => (
                <QuizCard key={z.id} q={z} count={z.questions.length} onClick={() => go(`edit/${z.id}`)}>
                  <span className="meta">Edited {new Date(z.updated_at).toLocaleDateString()}</span>
                  <div className="row qactions">
                    <button className="btn sm primary" disabled={!z.questions.length} onClick={() => go(`host/${z.id}`)}><Play size={15} />Host</button>
                    <button className="btn sm" onClick={() => go(`edit/${z.id}`)}><Pencil size={15} />Edit</button>
                    <span className="grow" />
                    <button className="iconbtn sm" title="Duplicate" aria-label="Duplicate" onClick={() => duplicate(z.id)}><Copy size={16} /></button>
                    <button className="iconbtn sm danger" title="Delete" aria-label="Delete" onClick={() => remove(z)}><Trash2 size={16} /></button>
                  </div>
                </QuizCard>))}
            </div>
          )
        ) : (
          <>
            <label className="search"><Search size={18} /><input placeholder="Search by title or description" value={q} onChange={(e) => setQ(e.target.value)} /></label>
            {pub === null ? <Spinner /> : !pub.length ? <div className="emptybox"><h2>No quizzes found</h2><p>Try a different word, or make one and set it to Public.</p></div> : (
              <div className="qgrid">{pub.map((z) => (
                <QuizCard key={z.id} q={z} onClick={() => go(`host/${z.id}`)}>
                  {z.description && <p className="desc">{z.description}</p>}
                  <div className="row qactions"><button className="btn sm primary" onClick={() => go(`host/${z.id}`)}><Play size={15} />Host</button><button className="btn sm" onClick={() => duplicate(z.id)}><Copy size={15} />Copy and edit</button></div>
                </QuizCard>))}</div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
