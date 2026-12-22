import { AlertCircle, LoaderCircle, Radio } from 'lucide-react';

export function Button({ children, className = '', variant = 'primary', ...props }) {
  return (
    <button className={`button button-${variant} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function SectionTitle({ eyebrow, title, action }) {
  return (
    <div className="section-title">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
      </div>
      {action}
    </div>
  );
}

export function Loading({ label = 'Loading data' }) {
  return <div className="state-card" role="status"><LoaderCircle className="spin" size={18} />{label}…</div>;
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="state-card state-error" role="alert">
      <AlertCircle size={18} />
      <span>{error || 'Something went wrong.'}</span>
      {onRetry && <button className="text-button" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function EmptyState({ title = 'Nothing here yet', children }) {
  return <div className="empty-state"><span className="empty-icon"><Radio size={20} /></span><strong>{title}</strong><p>{children}</p></div>;
}

export function StatusPill({ children, live = false }) {
  return <span className={`status-pill ${live ? 'is-live' : ''}`}>{live && <i aria-hidden="true" />}{children}</span>;
}
