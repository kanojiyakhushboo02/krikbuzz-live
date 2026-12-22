import { LockKeyhole, Shield, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { Button, ErrorState, Loading, SectionTitle } from '../components/Ui.jsx';

export default function Admin() {
  const { token, user } = useAuth();
  const admin = user?.role === 'admin';
  const { data, loading, error, refresh } = useResource('/matches/demo/admin', admin);
  const [action, setAction] = useState('start');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [submitError, setSubmitError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setSubmitError(''); setMessage('');
    try {
      const result = await api('/matches/demo/simulate', { method: 'POST', token, body: { action } });
      setMessage(result?.message || `The simulator ${action} request was accepted.`);
      await refresh();
    } catch (issue) {
      setSubmitError(issue.message);
    } finally {
      setBusy(false);
    }
  }

  const matchStats = data?.matchStats || {};
  const score = matchStats.score || {};
  const recentBalls = data?.recentBalls || [];

  return <div className="page-stack">
    <SectionTitle eyebrow="OPERATIONS" title="Admin controls" />
    {!admin ? <section className="panel access-denied"><span className="denied-icon"><LockKeyhole size={22} /></span><h2>Admin access required</h2><p>This area is only available to accounts with the admin role.</p></section> :
      <>
        <section className="panel admin-panel"><div className="panel-heading"><div><p className="eyebrow">DEMO MATCH</p><h2><Shield size={20} /> Match controls</h2></div><SlidersHorizontal size={19} className="panel-icon" /></div><p className="muted-copy">Actions are checked by the server and require an administrator token.</p>
          <form className="admin-form" onSubmit={submit}><label htmlFor="admin-action">Simulator action</label><select id="admin-action" value={action} onChange={(event) => setAction(event.target.value)}><option value="start">Start / resume simulator</option><option value="pause">Pause simulator</option><option value="step">Generate one delivery</option></select><Button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Apply control'}</Button></form>
          {submitError && <ErrorState error={submitError} />}{message && <p className="success-message" role="status">{message}</p>}
        </section>
        {loading && <Loading label="Loading admin match statistics" />}
        {error && <ErrorState error={error} onRetry={refresh} />}
        {data && <>
          <section className="panel leaderboard-panel">
            <div className="leaderboard-intro"><div><p className="eyebrow">SIMULATOR STATUS</p><h2>{data.simulator?.status || 'Unknown'}</h2></div><p>{data.connectedClients ?? 0} connected fans</p></div>
            <p className="muted-copy">Current innings: {matchStats.innings ?? '—'} · Score: {score.runs ?? 0}/{score.wickets ?? 0} · Overs: {score.overs ?? '0.0'} · Run rate: {matchStats.runRate ?? 0}</p>
            <p className="muted-copy">Stored match deliveries: {matchStats.deliveryCount ?? '—'} · Simulator interval: {data.simulator?.intervalMs ?? '—'} ms</p>
          </section>
          <section className="panel leaderboard-panel">
            <div className="leaderboard-intro"><div><p className="eyebrow">PERSISTED FEED</p><h2>Recent deliveries</h2></div></div>
            {recentBalls.length ? <div className="table-scroll"><table><thead><tr><th scope="col">SEQ</th><th scope="col">INNINGS</th><th scope="col">OVER.BALL</th><th scope="col">RESULT</th><th scope="col">COMMENTARY</th></tr></thead><tbody>
              {recentBalls.map((ball) => <tr key={ball.seq ?? ball.sequence}><td>{ball.seq ?? ball.sequence}</td><td>{ball.innings}</td><td>{ball.over}.{ball.ball}</td><td>{ball.wicket ? 'Wicket' : `${ball.runs} runs`}{ball.extraType && ball.extraType !== 'none' ? ` (${ball.extraType})` : ''}</td><td>{ball.commentary || '—'}</td></tr>)}
            </tbody></table></div> : <p className="muted-copy">No deliveries are stored yet.</p>}
          </section>
        </>}
      </>}
  </div>;
}
