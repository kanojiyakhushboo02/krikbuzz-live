import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import { Loading } from './components/Ui.jsx';
import Shell from './components/Shell.jsx';
import Admin from './pages/Admin.jsx';
import AskMatch from './pages/AskMatch.jsx';
import AuthPage from './pages/AuthPage.jsx';
import Community from './pages/Community.jsx';
import Landing from './pages/Landing.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import MatchCenter from './pages/MatchCenter.jsx';
import Predictions from './pages/Predictions.jsx';

function Protected({ children }) {
  const { user, checking } = useAuth();
  if (checking) return <div className="auth-loading"><Loading label="Checking your session" /></div>;
  return user ? children : <Navigate to="/login" replace />;
}

function GuestOnly({ children }) {
  const { user, checking } = useAuth();
  if (checking) return <div className="auth-loading"><Loading label="Checking your session" /></div>;
  return user ? <Navigate to="/app" replace /> : children;
}

export default function App() {
  return <Routes>
    <Route path="/" element={<Landing />} />
    <Route path="/login" element={<GuestOnly><AuthPage /></GuestOnly>} />
    <Route path="/signup" element={<GuestOnly><AuthPage /></GuestOnly>} />
    <Route path="/app" element={<Protected><Shell /></Protected>}>
      <Route index element={<MatchCenter />} />
      <Route path="predictions" element={<Predictions />} />
      <Route path="leaderboard" element={<Leaderboard />} />
      <Route path="community" element={<Community />} />
      <Route path="ask" element={<AskMatch />} />
      <Route path="admin" element={<Admin />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}
