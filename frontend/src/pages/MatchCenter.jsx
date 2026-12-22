import { Activity, ArrowRight, CircleHelp, Clock3, Radio, RefreshCw, Target, Trophy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getLastSequence, getWsUrl, saveLastSequence } from '../lib/api.js';
import { useResource } from '../hooks/useResource.js';
import { EmptyState, ErrorState, Loading, SectionTitle, StatusPill } from '../components/Ui.jsx';

function getSequence(ball) {
  return Number(ball?.seq ?? ball?.sequence ?? 0);
}

function formatOvers(score = {}) {
  return score.overs ?? `${Math.floor((score.legalBalls || 0) / 6)}.${(score.legalBalls || 0) % 6}`;
}

function describeBall(ball) {
  if (ball.commentary) return ball.commentary;
  if (ball.wicket) return `Wicket! ${ball.wicketType || 'A batter is out'}.`;
  if (ball.extraType) return `${ball.extraType} for ${ball.runs} run${ball.runs === 1 ? '' : 's'}.`;
  if (ball.runs === 0) return 'Dot ball.';
  if (ball.runs === 4) return 'Driven away to the boundary for four.';
  if (ball.runs === 6) return 'Launched over the rope for six.';
  return `${ball.runs} run${ball.runs === 1 ? '' : 's'} taken.`;
}

function deliveryLabel(ball) {
  if (ball.wicket) return 'W';
  if (ball.extraType === 'wide') return 'Wd';
  if (ball.extraType === 'no-ball') return 'Nb';
  return String(ball.runs ?? 0);
}

export default function MatchCenter() {
  const { data: result, loading, error, refresh } = useResource('/matches/demo');
  const match = useMemo(() => {
    if (!result) return null;
    const raw = result.match || result;
    return {
      ...raw,
      ...result.scoreboard,
      matchId: result.matchId || raw.publicId || raw.matchId,
      score: result.scoreboard?.score || raw.score,
      sequence: raw.sequence || raw.seq || 0,
      nextOverStarted: result.nextOverStarted,
    };
  }, [result]);
  const [liveMatch, setLiveMatch] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [historyError, setHistoryError] = useState('');
  const [connection, setConnection] = useState('connecting');
  const sequence = useRef(getLastSequence('demo'));
  const socketRef = useRef(null);

  useEffect(() => {
    if (!match) return;
    setLiveMatch((current) => current && current.sequence > match.sequence ? current : match);
  }, [match]);

  useEffect(() => {
    let active = true;
    api('/matches/demo/balls?since=0')
      .then(({ balls = [] }) => {
        if (!active) return;
        const ordered = [...balls].sort((a, b) => getSequence(a) - getSequence(b));
        const latest = ordered.reduce((value, ball) => Math.max(value, getSequence(ball)), 0);
        sequence.current = Math.max(sequence.current, latest);
        saveLastSequence('demo', sequence.current);
        setTimeline((current) => {
          const bySequence = new Map(current.map((ball) => [getSequence(ball), ball]));
          for (const ball of ordered) {
            if (getSequence(ball) > sequence.current - 100) bySequence.set(getSequence(ball), ball);
          }
          return [...bySequence.values()].sort((a, b) => getSequence(b) - getSequence(a)).slice(0, 40);
        });
      })
      .catch((issue) => {
        if (active) setHistoryError(issue.message || 'Unable to load previous deliveries.');
      });
    return () => { active = false; };
  }, []);

  const applyEvent = useCallback((frame) => {
    if (frame?.type === 'match-cycle') {
      setLiveMatch((current) => current && ({
        ...current,
        cycle: frame.cycle,
        innings: frame.innings,
        status: frame.status,
        score: { runs: 0, wickets: 0, legalBalls: 0, overs: '0.0', runRate: 0 },
      }));
      return;
    }
    if (frame?.type !== 'ball') return;
    const ball = frame.data || frame;
    const seq = getSequence(ball);
    if (!seq || seq <= sequence.current) return;
    sequence.current = seq;
    saveLastSequence('demo', seq);
    setTimeline((items) => [ball, ...items.filter((item) => getSequence(item) !== seq)].slice(0, 40));
    setLiveMatch((current) => {
      if (!current) return current;
      return {
        ...current,
        ...(ball.scoreboard || {}),
        sequence: seq,
        innings: ball.innings ?? current.innings,
        status: ball.status || current.status,
        nextOverStarted: ball.nextOverStarted ?? current.nextOverStarted,
        score: ball.score || ball.scoreboard?.score || current.score,
      };
    });
  }, []);

  useEffect(() => {
    let active = true;
    let socket;
    let initialTimer;
    let reconnectTimer;
    let stableTimer;
    let retry = 0;
    const connect = () => {
      if (!active || (socket && socket.readyState !== WebSocket.CLOSED)) return;
      setConnection(retry ? 'reconnecting' : 'connecting');
      socket = new WebSocket(getWsUrl('demo', sequence.current));
      socketRef.current = socket;
      socket.onopen = () => {
        window.clearTimeout(stableTimer);
        stableTimer = window.setTimeout(() => { retry = 0; }, 10000);
        if (active) setConnection('connected');
      };
      socket.onmessage = ({ data }) => {
        let event;
        try {
          event = JSON.parse(data);
        } catch {
          socket.close(1003, 'Invalid event payload');
          return;
        }
        applyEvent(event);
      };
      socket.onerror = () => socket.close();
      socket.onclose = () => {
        if (!active) return;
        window.clearTimeout(stableTimer);
        setConnection('reconnecting');
        retry += 1;
        reconnectTimer = window.setTimeout(connect, Math.min(1000 * (2 ** Math.min(retry - 1, 5)), 30000));
      };
    };
    const onOnline = () => {
      window.clearTimeout(reconnectTimer);
      if (!socket || socket.readyState === WebSocket.CLOSED) {
        connect();
      } else if (socket.readyState === WebSocket.OPEN) {
        socket.close(1000, 'Network restored');
      }
    };
    initialTimer = window.setTimeout(connect, 0);
    window.addEventListener('online', onOnline);
    return () => {
      active = false;
      window.clearTimeout(initialTimer);
      window.clearTimeout(reconnectTimer);
      window.clearTimeout(stableTimer);
      window.removeEventListener('online', onOnline);
      if (socketRef.current === socket) socketRef.current = null;
      socket?.close();
    };
  }, [applyEvent]);

  const current = liveMatch || match;
  const score = current?.score || {};
  const total = `${score.runs ?? 0}/${score.wickets ?? 0}`;
  const overs = formatOvers(score);
  const runRate = Number(score.runRate ?? (score.legalBalls ? (score.runs * 6) / score.legalBalls : 0));
  const target = current?.target ?? (current?.innings === 2 ? (current?.firstInningsRuns || 0) + 1 : null);
  const ballsRemaining = Math.max(0, (current?.oversPerInnings || 20) * 6 - (score.legalBalls || 0));
  const requiredRunRate = target && ballsRemaining
    ? Math.max(0, target - (score.runs || 0)) * 6 / ballsRemaining
    : null;
  const status = current?.status || 'Waiting for match feed';
  const isLive = status === 'live';
  const batting = current?.battingStats || current?.batters || [];
  const bowling = current?.bowlingStats || current?.bowlers || [];
  const rawExtras = score.extras ?? current?.extras;
  const extras = typeof rawExtras === 'number'
    ? { total: rawExtras }
    : rawExtras && typeof rawExtras === 'object' ? rawExtras : {};
  const totalExtras = extras.total ??
    (extras.wides ?? 0) + (extras.noBalls ?? 0) + (extras.byes ?? 0) + (extras.legByes ?? 0);

  return (
    <div className="page-stack">
      <SectionTitle eyebrow="MATCHDAY / LIVE" title="Match centre" action={<span className={`connection-pill connection-${connection}`}><i />{connection === 'connected' ? 'Connected' : connection === 'reconnecting' ? 'Reconnecting' : 'Connecting'}</span>} />
      {error && !current && <ErrorState error={error} onRetry={refresh} />}
      {loading && !current && <Loading label="Loading match feed" />}
      <section className="match-hero panel">
        <div className="match-hero-top"><StatusPill live={isLive}>{isLive ? 'LIVE NOW' : status}</StatusPill><span className="match-meta"><Radio size={14} />{current?.format || 'DEMO MATCH'}</span></div>
        <div className="match-scoreboard">
          <div className="score-side"><div className="team-crest crest-home">{(current?.battingTeam || current?.homeTeam || '—').slice(0, 3).toUpperCase()}</div><div className="score-team-copy"><strong>{current?.battingTeam || current?.homeTeam || 'Batting team'}</strong><small>Innings {current?.innings || 1}</small></div><div className="score-numbers"><strong>{current ? total : '—'}</strong><small>{overs} ov</small></div></div>
          <div className="score-divider"><span>VS</span><i /></div>
          <div className="score-side"><div className="team-crest crest-away">{(current?.bowlingTeam || current?.awayTeam || '—').slice(0, 3).toUpperCase()}</div><div className="score-team-copy"><strong>{current?.bowlingTeam || current?.awayTeam || 'Bowling team'}</strong><small>{target ? `Target ${target}` : 'Demo match'}</small></div><div className="score-numbers"><strong>{target ?? '—'}</strong><small>target</small></div></div>
        </div>
        <div className="match-hero-bottom"><span><Clock3 size={14} /> Over {overs} · Run rate {runRate.toFixed(2)}{requiredRunRate !== null ? ` · Required ${requiredRunRate.toFixed(2)}` : ''}</span><span className="sequence-label">FEED SEQ. {sequence.current}</span></div>
      </section>
      <section className="panel leaderboard-panel">
        <div className="leaderboard-intro"><div><p className="eyebrow">SCORECARD</p><h2>Innings {current?.innings || 1}</h2></div><p>Extras: Wides {extras.wides ?? 0} · No-balls {extras.noBalls ?? 0} · Byes {extras.byes ?? 0} · Leg-byes {extras.legByes ?? 0} · Total {totalExtras}</p></div>
        <div className="table-scroll"><table><thead><tr><th scope="col">BATTER</th><th scope="col">R</th><th scope="col">B</th><th scope="col">SR</th></tr></thead><tbody>
          {batting.length ? batting.map((player) => <tr key={player.name || player.batsman}><td>{player.name || player.batsman}</td><td>{player.runs ?? player.batterRuns ?? 0}</td><td>{player.balls ?? 0}</td><td>{Number(player.strikeRate ?? 0).toFixed(2)}</td></tr>) : <tr><td colSpan="4">Batting figures are not available yet.</td></tr>}
        </tbody></table></div>
        <div className="table-scroll"><table><thead><tr><th scope="col">BOWLER</th><th scope="col">O</th><th scope="col">R</th><th scope="col">W</th><th scope="col">ECO</th></tr></thead><tbody>
          {bowling.length ? bowling.map((player) => <tr key={player.name || player.bowler}><td>{player.name || player.bowler}</td><td>{player.overs ?? '0.0'}</td><td>{player.runs ?? 0}</td><td>{player.wickets ?? 0}</td><td>{Number(player.economy ?? 0).toFixed(2)}</td></tr>) : <tr><td colSpan="5">Bowling figures are not available yet.</td></tr>}
        </tbody></table></div>
      </section>

      <div className="match-columns">
        <section className="panel timeline-panel">
          <div className="panel-heading"><div><p className="eyebrow">BALL BY BALL</p><h2>Live timeline</h2></div><span className="feed-live"><i /> FEED</span></div>
          {timeline.length ? <ol className="timeline-list" aria-live="polite">
            {timeline.map((ball) => <li className="timeline-item" key={getSequence(ball)}><span className={`ball-mark ${ball.wicket ? 'ball-wicket' : ball.runs >= 4 ? 'ball-boundary' : ''}`}>{deliveryLabel(ball)}</span><div><p>{describeBall(ball)}</p><small>OVER {ball.over}.{ball.ball} · SEQUENCE {getSequence(ball)}</small></div></li>)}
          </ol> : <EmptyState title={loading ? 'Loading the match' : 'Waiting for the first ball'}>Ball-by-ball updates will appear here as soon as the live feed sends them.</EmptyState>}
          {historyError && <p className="form-error" role="alert">{historyError}</p>}
        </section>
        <aside className="side-stack">
          <section className="panel quick-actions"><div className="panel-heading"><div><p className="eyebrow">GET IN THE GAME</p><h2>Make your call</h2></div><Target size={19} className="panel-icon" /></div><p>Think you know what happens next? Put your cricket instincts to work.</p><Link className="panel-link" to="/app/predictions">Make a prediction <ArrowRight size={15} /></Link></section>
          <section className="panel match-help"><CircleHelp size={18} /><div><strong>Need context?</strong><p>Ask a question about this match and get a helpful answer.</p><Link to="/app/ask">Ask the match <ArrowRight size={14} /></Link></div></section>
          <section className="panel mini-leaderboard"><div className="panel-heading"><h2><Trophy size={17} /> Fan leaderboard</h2></div><p>Matchday rankings are powered by fan predictions.</p><Link className="panel-link" to="/app/leaderboard">See leaderboard <ArrowRight size={15} /></Link></section>
        </aside>
      </div>
      {!current && !loading && !error && <div className="state-card"><Activity size={16} /> No match data is available yet. The live feed is ready to reconnect.</div>}
      {current?.currentBatsman && <section className="panel"><div className="panel-heading"><h2>At the crease</h2></div><p>{current.currentBatsman} · {current.currentBowler || 'Bowler data pending'}</p></section>}
      {!current && <button className="button button-secondary" onClick={refresh}><RefreshCw size={16} /> Retry match feed</button>}
    </div>
  );
}
