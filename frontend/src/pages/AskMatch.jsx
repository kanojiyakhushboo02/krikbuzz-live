import { ArrowUpRight, Bot, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Button, SectionTitle } from '../components/Ui.jsx';

export default function AskMatch() {
  const { token } = useAuth();
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState([]);
  const suggestions = ['Who is the top scorer?', 'How many wickets have fallen?', 'What is the current run rate?', 'How many runs are needed to win?', 'Who is bowling?', 'How many runs did the last over produce?'];

  async function ask(event) {
    event.preventDefault();
    const prompt = question.trim();
    if (!prompt || busy) return;
    setBusy(true); setError('');
    try {
      const result = await api('/matches/demo/ask', { method: 'POST', token, body: { question: prompt } });
      setHistory((items) => [...items, { question: prompt, answer: result?.answer || 'The match service did not return an answer.' }]);
      setQuestion('');
    } catch (issue) {
      setError(issue.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="page-stack">
    <SectionTitle eyebrow="A LITTLE MORE CONTEXT" title="Ask the match" />
    <section className="ask-hero panel"><span className="ask-orbit"><Bot size={29} /></span><p className="eyebrow">MATCHDAY ASSISTANT</p><h2>Ask the Match</h2><p>Your intelligent cricket companion. Get answers grounded in stored match data.</p>
      <div className="choice-grid">{suggestions.map((suggestion) => <button type="button" className="choice-option" key={suggestion} onClick={() => setQuestion(suggestion)}>{suggestion}</button>)}</div>
      <form className="ask-form" onSubmit={ask}><label htmlFor="match-question" className="sr-only">Ask a question about the match</label><textarea id="match-question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Who is the top scorer?" rows="3" maxLength={300} /><div className="ask-form-bottom"><span>{question.length}/300</span><Button type="submit" disabled={busy || !question.trim()}>{busy ? 'Thinking…' : <>Ask <ArrowUpRight size={16} /></>}</Button></div></form>
      {error && <p className="form-error" role="alert">{error}</p>}
      {busy && <div className="answer-card" role="status"><Sparkles size={16} className="spin" /> Checking the live match context…</div>}
      {history.map(({ question: asked, answer }, index) => <div className="answer-card" aria-live="polite" key={`${index}-${asked}`}><p className="asked-question">{asked}</p><div className="answer-label"><Bot size={16} /> MATCHDAY ANSWER</div><p>{answer}</p></div>)}
    </section>
    <p className="quiet-note">The assistant can only answer with information available to the match service. Always check official match information for decisions.</p>
  </div>;
}
