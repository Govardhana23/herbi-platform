import { useState, useRef, useEffect } from 'react';
import { sendChat } from '../utils/api';
import PageHeader from '../components/PageHeader';
import Icon from '../components/icons';

const SUGGESTIONS = [
  'Why is my plant stressed?',
  'Predict growth',
  'Plant health summary',
  'Care tips',
];

export default function AIAssistant() {
  const [messages, setMessages] = useState([
    { type: 'ai', text: "Hello! I'm Herbi AI, your plant health assistant. Ask me anything about your plants' structural health, care tips, or growth predictions." }
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesBoxRef = useRef(null);

  useEffect(() => {
    const box = messagesBoxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages, isTyping]);

  const handleSend = async (text) => {
    const query = text || input;
    if (!query.trim() || isTyping) return;

    // Conversation history for multi-turn context (exclude the static greeting)
    const history = messages
      .filter(m => m.text)
      .slice(-10)
      .map(m => ({ role: m.type === 'user' ? 'user' : 'assistant', content: m.text }));

    setMessages(prev => [...prev, { type: 'user', text: query }]);
    setInput('');
    setIsTyping(true);

    try {
      const data = await sendChat(query, history);

      setIsTyping(false);
      setMessages(prev => [...prev, {
        type: 'ai',
        text: data.response || "Sorry, I couldn't reach the backend.",
      }]);
    } catch (err) {
      console.error(err);
      setIsTyping(false);
      setMessages(prev => [...prev, {
        type: 'ai',
        text: `⚠️ ${err.message || 'Error connecting to the AI server. Is the backend running?'}`,
      }]);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence · Groq Llama"
        title="AI Plant Assistant"
        subtitle="Diagnosis and care recommendations grounded in your live plant graph, PSSI history and sensor readings"
        actions={
          <>
            <span className="badge badge-green"><span className="live-dot" style={{ width: 6, height: 6 }} /> Online</span>
            <span className="badge badge-purple">Context-aware</span>
          </>
        }
      />

      <div className="glass-card section-card" style={{ marginBottom: 0 }}>
        <div className="suggestions">
          {SUGGESTIONS.map(s => (
            <button key={s} className="suggestion-chip" onClick={() => handleSend(s)} disabled={isTyping}>{s}</button>
          ))}
        </div>

        <div className="chat-container">
          <div className="chat-messages" ref={messagesBoxRef}>
            {messages.map((msg, i) => (
              <div key={i} className={`chat-bubble ${msg.type}`}>
                {msg.type === 'ai' && (
                  <div className="chat-author">
                    <span className="chat-author-icon"><Icon name="bot" size={13} /></span>
                    Herbi AI
                  </div>
                )}
                {msg.type === 'ai' ? <ChatMarkdown text={msg.text} /> : <div style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</div>}
              </div>
            ))}
            {isTyping && (
              <div className="chat-bubble ai">
                <div className="chat-author">
                  <span className="chat-author-icon"><Icon name="bot" size={13} /></span>
                  Herbi AI
                </div>
                <div className="typing-indicator">
                  <span></span><span></span><span></span>
                </div>
              </div>
            )}
          </div>

          <div className="chat-input-area">
            <input
              className="chat-input"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSend()}
              placeholder="Ask about plant health, care tips, or predictions…"
              aria-label="Message to Herbi AI"
            />
            <button className="btn btn-primary" onClick={() => handleSend()} disabled={isTyping || !input.trim()} aria-label="Send message">
              <Icon name="send" size={14} />
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Lightweight safe Markdown renderer for AI replies ─── */
function renderInline(text) {
  const parts = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m;
  let k = 0;
  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('**')) {
      parts.push(<strong key={k++}>{tok.slice(2, -2)}</strong>);
    } else {
      parts.push(<code key={k++}>{tok.slice(1, -1)}</code>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

const isTableRow = (l) => {
  const t = l.trim();
  return t.startsWith('|') && t.endsWith('|');
};
const isHeadingLine = (l) => /^#{1,4}\s+/.test(l.trim());
const isBulletLine = (l) => /^\s*[-*•]\s+/.test(l);
const isNumberLine = (l) => /^\s*\d+[.)]\s+/.test(l);

function ChatMarkdown({ text }) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) { i++; continue; }

    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push(<hr key={key++} className="chat-md-hr" />);
      i++;
      continue;
    }

    if (isHeadingLine(trimmed)) {
      const content = trimmed.replace(/^#{1,4}\s+/, '').replace(/\*\*/g, '');
      blocks.push(<h4 key={key++} className="chat-md-heading">{renderInline(content)}</h4>);
      i++;
      continue;
    }

    if (isTableRow(line)) {
      const rows = [];
      let header = null;
      while (i < lines.length && isTableRow(lines[i])) {
        const cells = lines[i].trim().slice(1, -1).split('|').map(c => c.trim());
        const isSeparator = cells.every(c => /^:?-{2,}:?$/.test(c));
        if (!isSeparator) {
          if (!header) header = cells;
          else rows.push(cells);
        }
        i++;
      }
      if (header) {
        blocks.push(
          <div key={key++} className="chat-md-table-wrap">
            <table className="chat-md-table">
              <thead>
                <tr>{header.map((c, ci) => <th key={ci}>{renderInline(c)}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((r, ri) => (
                  <tr key={ri}>{r.map((c, ci) => <td key={ci}>{renderInline(c)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    if (isBulletLine(line)) {
      const items = [];
      while (i < lines.length && isBulletLine(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={key++} className="chat-md-list">
          {items.map((it, ii) => <li key={ii}>{renderInline(it)}</li>)}
        </ul>
      );
      continue;
    }

    if (isNumberLine(line)) {
      const items = [];
      while (i < lines.length && isNumberLine(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={key++} className="chat-md-list">
          {items.map((it, ii) => <li key={ii}>{renderInline(it)}</li>)}
        </ol>
      );
      continue;
    }

    // Paragraph: gather consecutive plain lines
    const para = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !isHeadingLine(lines[i]) &&
      !isBulletLine(lines[i]) &&
      !isNumberLine(lines[i]) &&
      !isTableRow(lines[i]) &&
      !/^(-{3,}|\*{3,})$/.test(lines[i].trim())
    ) {
      para.push(lines[i].trim());
      i++;
    }
    blocks.push(<p key={key++} className="chat-md-p">{renderInline(para.join(' '))}</p>);
  }

  return <div className="chat-md">{blocks}</div>;
}
