import { ArrowRight, Activity, MessageCircle, Sparkles, Trophy, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useResource } from '../hooks/useResource.js';

export default function Landing() {
  const { data, loading } = useResource('/matches');
  const matches = data?.matches || [];
  const match = matches.find((item) => item.matchId === 'demo' || item.publicId === 'demo') || matches[0];
  const score = match?.score || {};

  return (
    <div className="landing">
      <header className="landing-header">
        <Link to="/" className="brand"><span className="brand-mark">K</span><span>krikbuzz<span className="brand-light"> live</span></span></Link>
        <nav aria-label="Main navigation"><a href="#experience">Home</a><a href="#live-match">Live Matches</a><a href="#about">About</a></nav>
        <div className="landing-actions"><Link className="login-link" to="/login">Login</Link><Link className="button button-primary landing-cta" to="/signup">Sign Up <ArrowRight size={16} /></Link></div>
      </header>
      <main>
        <section className="hero" id="experience">
          <div className="hero-copy"><span className="auth-tag"><span className="pulse-dot" /> CRICKET, IN REAL TIME</span><h1>Every Ball.<br />Every Moment.<br /><em>Live.</em></h1><p>Experience cricket like never before with real-time scores, AI commentary and fan predictions.</p><div className="hero-actions"><Link to="/app" className="button button-primary">Watch Live Match <ArrowRight size={17} /></Link><Link className="hero-secondary" to="/signup">Join the Community <ArrowRight size={15} /></Link></div><div className="hero-proof"><div className="proof-avatars"><span>K</span><span>R</span><span>+</span></div><span>Made for the ones who never miss a ball</span></div></div>
          <div className="hero-art" aria-label="Live cricket match experience preview">
            <div className="art-glow" /><div className="score-preview" id="live-match">
              <div className="score-head"><span className="live-label"><i /> {match?.status === 'live' ? 'LIVE MATCH' : 'DEMO MATCH'}</span><span className="score-format">{match ? `INNINGS ${match.innings || 1}` : loading ? 'LOADING MATCH' : 'MATCH FEED'}</span></div>
              <div className="score-match-title">MATCH CENTRE <span>•</span> DEMO</div>
              <div className="score-teams"><div className="score-team"><span className="team-badge badge-blue">{(match?.battingTeam || match?.homeTeam || '—').slice(0, 3).toUpperCase()}</span><div><strong>{match?.battingTeam || match?.homeTeam || 'Demo match'}</strong><small>Current innings</small></div><b>{match ? `${score.runs ?? 0}/${score.wickets ?? 0}` : '—'}</b></div><div className="score-team"><span className="team-badge badge-gold">{(match?.bowlingTeam || match?.awayTeam || '—').slice(0, 3).toUpperCase()}</span><div><strong>{match?.bowlingTeam || match?.awayTeam || 'Waiting for teams'}</strong><small>{match?.target ? `Target ${match.target}` : 'Demo match'}</small></div><b>{match ? `${score.overs ?? `${Math.floor((score.legalBalls || 0) / 6)}.${(score.legalBalls || 0) % 6}`} ov` : '—'}</b></div></div>
              <div className="score-preview-foot"><span>{match ? match.status : loading ? 'Loading live match…' : 'Match feed unavailable'}</span><span className="feed-dots"><i /><i /><i /></span></div>
            </div>
            <div className="art-float float-top"><Activity size={17} /><span>Every ball,<br /><b>as it happens</b></span></div><div className="art-float float-bottom"><Sparkles size={17} /><span>Make your<br /><b>call count</b></span></div>
          </div>
          <div className="hero-bottom-note"><span>01 / 04</span><div /><span>REAL FANS. REAL-TIME CRICKET.</span></div>
        </section>
        <section className="feature-strip" id="features">
          <div className="feature-intro"><p className="eyebrow">MORE THAN A SCORE</p><h2>Make every<br />moment <em>yours.</em></h2></div>
          <div className="feature-card"><span className="feature-icon"><Activity size={20} /></span><h3>Live match centre</h3><p>Follow the score and ball-by-ball story as it unfolds.</p></div>
          <div className="feature-card"><span className="feature-icon"><Sparkles size={20} /></span><h3>AI match companion</h3><p>Get grounded commentary and ask questions about the live match.</p></div>
          <div className="feature-card"><span className="feature-icon"><MessageCircle size={20} /></span><h3>Feel the crowd</h3><p>Chat, celebrate, and debate with fans who get it.</p></div>
          <div className="feature-card"><span className="feature-icon"><Trophy size={20} /></span><h3>Climb the board</h3><p>Turn your cricket knowledge into bragging rights.</p></div>
        </section>
        <section className="how-it-works" id="about">
          <p className="eyebrow">HOW IT WORKS</p><h2>Three steps. Every moment.</h2>
          <div className="steps-grid">
            <article><span>01</span><h3>Follow the live match</h3><p>Scores and ball-by-ball updates arrive from the live match feed.</p></article>
            <article><span>02</span><h3>Make your prediction</h3><p>Choose a runs bucket for the next over before it begins.</p></article>
            <article><span>03</span><h3>Join the conversation</h3><p>Chat with fans and ask grounded questions about match data.</p></article>
          </div>
        </section>
      </main>
      <footer className="landing-footer"><Link to="/" className="brand"><span className="brand-mark">K</span><span>krikbuzz<span className="brand-light"> live</span></span></Link><span>Built for every kind of cricket fan.</span><span>© 2026 Krikbuzz Live</span></footer>
    </div>
  );
}
