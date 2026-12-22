import { Medal, Trophy } from 'lucide-react';
import { useCallback } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useMatchSocket } from '../hooks/useMatchSocket.js';
import { useResource } from '../hooks/useResource.js';
import { EmptyState, ErrorState, Loading, SectionTitle } from '../components/Ui.jsx';

export default function Leaderboard() {
  const { user } = useAuth();
  const { data, loading, error, refresh } = useResource('/matches/demo/leaderboard');
  const rows = data?.leaderboard || [];
  const updateAtOverEnd = useCallback((event) => {
    if (event.type !== 'ball') return;
    const ball = event.data || event;
    const legalBalls = ball.score?.legalBalls ?? ball.scoreboard?.score?.legalBalls;
    if (Number.isInteger(legalBalls) && legalBalls % 6 === 0) refresh();
  }, [refresh]);
  useMatchSocket(updateAtOverEnd);

  return <div className="page-stack">
    <SectionTitle eyebrow="THE CROWD KNOWS" title="Leaderboard" action={<span className="period-pill"><Trophy size={14} /> Matchday</span>} />
    <section className="panel leaderboard-panel">
      <div className="leaderboard-intro"><div><p className="eyebrow">CURRENT MATCH</p><h2>Fan rankings</h2></div><p>Every correct call earns its place here.</p></div>
      {loading && <Loading label="Loading leaderboard" />}
      {error && <ErrorState error={error} onRetry={refresh} />}
      {!loading && !error && !rows.length && <EmptyState title="The board is wide open">Rankings appear when fans make predictions and the match service records scores.</EmptyState>}
      {rows.length > 0 && <div className="table-scroll"><table><thead><tr><th scope="col">RANK</th><th scope="col">FAN</th><th scope="col">PREDICTIONS</th><th scope="col">CORRECT</th><th scope="col">ACCURACY</th><th scope="col">POINTS</th></tr></thead><tbody>{rows.map((entry, index) => {
        const name = entry.name || entry.displayName || entry.username || 'Fan';
        const isCurrentUser = String(entry.userId || entry.id) === String(user?.id || user?._id);
        return <tr className={isCurrentUser ? 'current-user-row' : ''} key={entry.userId || entry.id || `${name}-${index}`}><td><span className={`rank-badge rank-${entry.rank ?? index + 1}`}>{index < 3 ? <Medal size={15} /> : entry.rank ?? index + 1}</span></td><td><div className="rank-user"><span className="avatar">{name.slice(0, 1).toUpperCase()}</span><strong>{name}{isCurrentUser ? ' (you)' : ''}</strong></div></td><td>{entry.totalPredictions ?? entry.predictions ?? 0}</td><td>{entry.correctPredictions ?? entry.correct ?? 0}</td><td>{entry.accuracy ?? 0}%</td><td className="points-cell">{entry.totalPoints ?? entry.points ?? 0}</td></tr>;
      })}</tbody></table></div>}
    </section>
    <p className="quiet-note">Rankings are provided by the Krikbuzz Live service and update as over results are recorded.</p>
  </div>;
}
