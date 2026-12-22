import { ArrowRight, Check, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useMatchSocket } from '../hooks/useMatchSocket.js';
import { useResource } from '../hooks/useResource.js';
import { EmptyState, ErrorState, Loading, SectionTitle } from '../components/Ui.jsx';

const buckets = [
  { value: '0-5', label: '0–5 Runs' },
  { value: '6-10', label: '6–10 Runs' },
  { value: '11+', label: '11+ Runs' },
];

export default function Predictions() {
  const { token } = useAuth();
  const { data, loading, error, refresh } = useResource('/matches/demo');
  const { data: predictionData, refresh: refreshPredictions } = useResource('/matches/demo/predictions');
  const [match, setMatch] = useState(null);
  const [choice, setChoice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [submitError, setSubmitError] = useState('');
  const matchData = useMemo(() => {
    if (!data) return null;
    const raw = data.match || data;
    return {
      ...raw,
      ...data.scoreboard,
      score: data.scoreboard?.score || raw.score,
      status: raw.status,
      nextOverStarted: data.nextOverStarted,
    };
  }, [data]);

  useEffect(() => {
    if (matchData?.matchId === 'demo' || matchData?._id) setMatch(matchData);
  }, [matchData]);

  const handleEvent = useCallback((event) => {
    if (event.type === 'match-cycle') {
      refreshPredictions();
      setMatch((current) => current && ({
        ...current,
        cycle: event.cycle,
        innings: event.innings,
        status: event.status,
        score: { runs: 0, wickets: 0, legalBalls: 0 },
        nextOverStarted: false,
      }));
      return;
    }
    if (event.type !== 'ball') return;
    const ball = event.data || event;
    const legalBalls = ball.score?.legalBalls ?? ball.scoreboard?.score?.legalBalls;
    if (Number.isInteger(legalBalls) && legalBalls % 6 === 0) refreshPredictions();
    setMatch((current) => current && ({
      ...current,
      innings: ball.innings ?? current.innings,
      sequence: ball.seq ?? current.sequence,
      score: ball.score || ball.scoreboard?.score || current.score,
      nextOverStarted: ball.nextOverStarted ?? current.nextOverStarted,
    }));
  }, [refreshPredictions]);
  useMatchSocket(handleEvent);

  const innings = match?.innings || 1;
  const score = match?.score || {};
  const legalBalls = score.legalBalls || 0;
  const over = Math.floor(legalBalls / 6) + 1;
  const locked = Boolean(match?.nextOverStarted) || legalBalls % 6 !== 0 || match?.status !== 'live';
  const latestPrediction = [...(predictionData?.predictions || [])]
    .sort((a, b) => b.cycle - a.cycle || b.innings - a.innings || b.over - a.over)[0];

  async function submit(event) {
    event.preventDefault();
    if (!choice || !match || locked || submitting) return;
    setSubmitting(true); setNotice(''); setSubmitError('');
    try {
      const result = await api('/matches/demo/predictions', {
        method: 'POST',
        token,
        body: { innings, over, bucket: choice },
      });
      setNotice(result?.message || `Your ${choice} runs prediction for over ${over} is locked in.`);
      setChoice('');
      refresh();
      refreshPredictions();
    } catch (issue) {
      setSubmitError(issue.message);
      if (issue.status === 409) refreshPredictions();
    } finally {
      setSubmitting(false);
    }
  }

  return <div className="page-stack">
    <SectionTitle eyebrow="TRUST YOUR READ" title="Predictions" />
    <div className="feature-banner"><span className="banner-icon"><Sparkles size={20} /></span><div><strong>Predict the runs scored in the next over.</strong><p>One prediction per over. The match service locks predictions as soon as the over begins.</p></div></div>
    {loading && !match && <Loading label="Loading the live match" />}
    {error && !match && <ErrorState error={error} onRetry={refresh} />}
    {!loading && !error && !match && <section className="panel"><EmptyState title="Match feed unavailable">Predictions will be available when the demo match is online.</EmptyState></section>}
    {match && <section className="panel prediction-card">
      <div className="panel-heading"><div><p className="eyebrow">INNINGS {innings} · OVER {over}</p><h2>{locked ? 'This over is locked' : 'How many runs next over?'}</h2></div><span className={`market-open ${locked ? 'market-locked' : ''}`}>{locked ? 'LOCKED' : 'OPEN'}</span></div>
      <p className="muted-copy">Current score: {score.runs ?? 0}/{score.wickets ?? 0} after {Math.floor(legalBalls / 6)}.{legalBalls % 6} overs.</p>
      <form onSubmit={submit}>
        <div className="choice-grid">{buckets.map(({ value, label }) => <button type="button" className={`choice-option ${choice === value ? 'selected' : ''}`} key={value} onClick={() => setChoice(value)} aria-pressed={choice === value} disabled={locked || submitting}>{label}{choice === value && <Check size={16} />}</button>)}</div>
        <button className="button button-primary" disabled={submitting || !choice || locked}>{submitting ? 'Submitting…' : locked ? 'Prediction window closed' : 'Lock in prediction'} <ArrowRight size={16} /></button>
      </form>
      {latestPrediction && <p className="quiet-note">Your latest pick: innings {latestPrediction.innings}, over {latestPrediction.over} · {latestPrediction.bucket} · {latestPrediction.points === null ? 'Waiting for over result' : `${latestPrediction.points} points`}</p>}
    </section>}
    {notice && <p className="success-message" role="status">{notice}</p>}
    {submitError && <p className="form-error" role="alert">{submitError}</p>}
  </div>;
}
