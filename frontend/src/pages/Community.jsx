import { MessageCircle, Send } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useMatchSocket } from '../hooks/useMatchSocket.js';
import { useResource } from '../hooks/useResource.js';
import { Button, EmptyState, ErrorState, Loading, SectionTitle } from '../components/Ui.jsx';

function messageId(item) {
  return String(item.id || item._id || item.messageId || '');
}

export default function Community() {
  const { token, user } = useAuth();
  const { data, setData, loading, error, refresh } = useResource('/matches/demo/chat');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState('');
  const messages = data?.messages || [];
  const endRef = useRef(null);

  const receive = useCallback((event) => {
    if (event.type !== 'chat') return;
    const incoming = event.data || event;
    setData((current) => {
      const currentMessages = current?.messages || [];
      if (messageId(incoming) && currentMessages.some((item) => messageId(item) === messageId(incoming))) return current;
      return { ...(current || {}), messages: [...currentMessages, incoming] };
    });
  }, [setData]);
  const connection = useMatchSocket(receive);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  async function send(event) {
    event.preventDefault();
    const text = message.trim();
    if (!text || busy) return;
    setBusy(true); setSendError('');
    try {
      const result = await api('/matches/demo/chat', { method: 'POST', token, body: { text } });
      const saved = result?.message || result;
      setData((current) => {
        const currentMessages = current?.messages || [];
        if (messageId(saved) && currentMessages.some((item) => messageId(item) === messageId(saved))) return current;
        return { ...(current || {}), messages: [...currentMessages, saved] };
      });
      setMessage('');
    } catch (issue) {
      setSendError(issue.status === 429 ? 'Chat is moving fast—please wait a few seconds before sending another message.' : issue.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="page-stack">
    <SectionTitle eyebrow="THE STANDS ARE OPEN" title="Fan chat" action={<span className="period-pill"><MessageCircle size={14} /> {connection === 'connected' ? 'Live matchday room' : 'Reconnecting…'}</span>} />
    <section className="panel chat-panel">
      <div className="chat-heading"><div><p className="eyebrow">DEMO MATCH</p><h2>In the stands</h2></div><span className="chat-room-status"><i /> {connection === 'connected' ? 'Live' : 'Connecting'}</span></div>
      <div className="chat-messages" aria-live="polite">
        {loading && <Loading label="Loading chat" />}
        {error && <ErrorState error={error} onRetry={refresh} />}
        {!loading && !error && !messages.length && <EmptyState title="First one in?">There are no messages yet. Start the matchday conversation.</EmptyState>}
        {messages.map((item, index) => {
          const own = String(item.userId?._id || item.userId || item.user?.id || '') === String(user?.id || user?._id || '');
          const name = item.username || item.displayName || item.user?.name || item.name || 'Fan';
          const text = item.text || item.message || '';
          return <article className={`chat-message ${own ? 'own-message' : ''}`} key={messageId(item) || `${item.createdAt}-${index}`}><span className="avatar">{name.slice(0, 1).toUpperCase()}</span><div className="chat-message-body"><div className="chat-byline"><strong>{name}</strong><time>{item.createdAt ? new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</time></div><p>{text}</p></div></article>;
        })}
        <div ref={endRef} />
      </div>
      {sendError && <p className="form-error chat-error" role="alert">{sendError}</p>}
      <form className="chat-composer" onSubmit={send}><label className="sr-only" htmlFor="chat-message">Write a message</label><input id="chat-message" value={message} onChange={(event) => setMessage(event.target.value)} maxLength={300} placeholder="Say something about the match…" /><Button type="submit" disabled={busy || !message.trim()} aria-label="Send message">{busy ? 'Sending…' : <><Send size={16} /><span>Send</span></>}</Button></form>
      <p className="quiet-note">Keep it respectful. Messages are moderated and limited to 5 every 10 seconds.</p>
    </section>
  </div>;
}
