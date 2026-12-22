import { Activity, Bot, ChevronDown, Crown, LogOut, Menu, MessageCircle, Shield, Sparkles, Trophy, X } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const links = [
  { to: '/app', label: 'Match centre', icon: Activity, end: true },
  { to: '/app/predictions', label: 'Predictions', icon: Sparkles },
  { to: '/app/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/app/community', label: 'Fan chat', icon: MessageCircle },
  { to: '/app/ask', label: 'Ask the match', icon: Bot },
];

export default function Shell() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const admin = user?.role === 'admin';
  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="brand"><span className="brand-mark">K</span><span>krikbuzz<span className="brand-light"> live</span></span></div>
        <div className="nav-caption">YOUR GAME</div>
        <nav aria-label="Main navigation">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={closeMenu} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
            </NavLink>
          ))}
          {admin && <><div className="nav-caption nav-caption-spaced">MANAGE</div><NavLink to="/app/admin" onClick={closeMenu} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Shield size={18} /><span>Admin controls</span></NavLink></>}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-promo"><div className="promo-icon"><Crown size={16} /></div><strong>Feel every ball.</strong><p>Live cricket, powered by the crowd.</p></div>
          <button className="profile-button" onClick={() => { logout(); navigate('/'); }}>
            <span className="avatar">{(user?.name || user?.email || 'F').slice(0, 1).toUpperCase()}</span>
            <span className="profile-copy"><strong>{user?.name || user?.email || 'Fan'}</strong><small>Sign out</small></span><LogOut size={16} />
          </button>
        </div>
      </aside>
      {menuOpen && <button className="mobile-backdrop" aria-label="Close navigation" onClick={closeMenu} />}
      <div className="main-column">
        <header className="topbar">
          <button className="mobile-menu" aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>Matchday</strong><ChevronDown size={14} /></div>
          <div className="topbar-right"><span className="connection-indicator"><i /> Live updates</span><span className="topbar-avatar">{(user?.name || 'F').slice(0, 1).toUpperCase()}</span></div>
        </header>
        <main className="content"><Outlet /></main>
      </div>
    </div>
  );
}
