import { ArrowLeft, ArrowRight, Eye, EyeOff, Zap } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function AuthPage() {
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const signup = pathname === '/signup' || params.get('mode') === 'signup';
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { authenticate } = useAuth();
  const navigate = useNavigate();

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(form.entries());
    if (signup && body.password !== body.confirmPassword) {
      setError('Passwords do not match.');
      setBusy(false);
      return;
    }
    delete body.confirmPassword;
    try {
      await authenticate(signup ? '/auth/signup' : '/auth/login', body);
      navigate('/app');
    } catch (issue) {
      setError(issue.message || 'Unable to continue. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-visual">
        <div className="auth-brand"><Link to="/" className="brand"><span className="brand-mark">K</span><span>krikbuzz<span className="brand-light"> live</span></span></Link></div>
        <div className="auth-visual-copy">
          <span className="auth-tag"><Zap size={14} fill="currentColor" /> THE GAME, TOGETHER</span>
          <h1>Every ball<br />has a <em>story.</em></h1>
          <p>Follow the action. Back your instincts. Be part of the match.</p>
        </div>
        <div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" />
        <div className="auth-visual-foot"><span>01 — LIVE SCORES</span><span>02 — BIG MOMENTS</span><span>03 — YOUR CREW</span></div>
      </div>
      <div className="auth-form-wrap">
        <Link className="back-link" to="/"><ArrowLeft size={16} /> Back to home</Link>
        <div className="auth-form-inner">
          <p className="eyebrow">{signup ? 'JOIN THE CROWD' : 'GOOD TO SEE YOU'}</p>
          <h2>{signup ? 'Create your account' : 'Welcome back'}</h2>
          <p className="auth-subtitle">{signup ? 'Your seat in the stands is waiting.' : 'Pick up right where the match left off.'}</p>
          <form onSubmit={submit} className="form-stack">
            {signup && <label>Full name<input name="name" autoComplete="name" placeholder="How should we call you?" required /></label>}
            <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required /></label>
            <label>Password<div className="password-input"><input name="password" type={showPassword ? 'text' : 'password'} autoComplete={signup ? 'new-password' : 'current-password'} placeholder="At least 10 characters" minLength={10} required /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
            {signup && <label>Confirm password<input name="confirmPassword" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Enter your password again" minLength={10} required /></label>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="submit" className="button button-primary auth-submit" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'} {!busy && <ArrowRight size={17} />}</button>
          </form>
          <p className="auth-switch">{signup ? 'Already in the crowd?' : 'New to Krikbuzz?'} <Link to={signup ? '/login' : '/signup'}>{signup ? 'Sign in' : 'Create an account'}</Link></p>
        </div>
        <div className="auth-legal">By continuing, you agree to our Terms of Service and Privacy Policy.</div>
      </div>
    </div>
  );
}
