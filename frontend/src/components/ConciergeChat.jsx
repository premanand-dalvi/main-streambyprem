import { useEffect, useRef, useState } from 'react';
import { X, Send, MessageSquareText, Loader2, AlertCircle } from 'lucide-react';
import { apiFetch } from '../lib/api.js';

const STARTER_PROMPTS = [
  'Recommend a sci-fi film in the catalog',
  'Compare the membership plans',
  'How do I upload a custom thumbnail?',
  'Which film is best for a short watch?',
];

export default function ConciergeChat({ open, onClose }) {
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Welcome to StreamVerse. Ask for film recommendations from our current collection, compare membership tiers, or get help uploading your own work.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const timer = setTimeout(() => inputRef.current?.focus(), 120);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(timer);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, error]);

  const sendMessage = async (textOverride) => {
    const trimmed = String(textOverride ?? input).trim();
    if (!trimmed || loading) return;

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text }));

    const userMsg = { id: `u_${Date.now()}`, role: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setError('');
    setLoading(true);

    try {
      const data = await apiFetch('/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
        }),
      });
      setMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'assistant', text: data.reply },
      ]);
    } catch (err) {
      setError(err.message || 'Unable to reach the concierge right now.');
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex justify-end bg-black/55 backdrop-blur-[2px] animate-cinema-fade-in"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="StreamVerse Cinema Concierge"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] h-full bg-[#111115] border-l border-white/[0.1] flex flex-col shadow-2xl"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-md bg-[#d9a441]/12 border border-[#d9a441]/30 flex items-center justify-center text-[#d9a441] shrink-0">
              <MessageSquareText className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-[17px] font-semibold text-[#f4f3ef] leading-tight">
                Cinema Concierge
              </h2>
              <p className="text-[12px] text-[#9e9b95] truncate">
                Curator & member guide
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close concierge"
            className="w-8 h-8 rounded-md text-[#9e9b95] hover:text-[#f4f3ef] hover:bg-white/[0.06] flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <span className="text-[11px] uppercase tracking-[0.12em] text-[#6b6862] mb-1.5 px-1">
                {msg.role === 'user' ? 'You' : 'Concierge'}
              </span>
              <div
                className={`max-w-[90%] rounded-lg px-4 py-3 text-[13.5px] leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#f4f3ef] text-[#0d0d0f]'
                    : 'bg-[#1a1a20] border border-white/[0.08] text-[#e8e6e1]'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-[13px] text-[#9e9b95] px-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#d9a441]" />
              <span>Consulting catalog…</span>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-[#c81e2c]/40 bg-[#c81e2c]/10 px-4 py-3 text-[13px] text-[#f5b4ba] flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#e05260]" />
              <span>{error}</span>
            </div>
          )}

          {messages.length <= 1 && !loading && (
            <div className="pt-2">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#6b6862] mb-2.5 px-0.5">
                Suggested prompts
              </p>
              <div className="flex flex-col gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="text-left text-[13px] text-[#d5d2cc] hover:text-[#f4f3ef] px-3.5 py-2.5 rounded-md border border-white/[0.08] hover:border-[#d9a441]/40 bg-white/[0.02] hover:bg-white/[0.04] transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="px-5 py-4 border-t border-white/[0.08] bg-[#0d0d0f]"
        >
          <div className="flex items-end gap-2.5">
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="Ask about films, plans, or uploads…"
              maxLength={2000}
              className="flex-1 resize-none rounded-md bg-[#18181e] border border-white/[0.1] focus:border-[#d9a441]/60 focus:outline-none px-3.5 py-2.5 text-[13.5px] text-[#f4f3ef] placeholder:text-[#6b6862] max-h-28"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Send message"
              className="w-10 h-10 rounded-md bg-[#d9a441] hover:bg-[#e5b353] disabled:opacity-35 disabled:cursor-not-allowed text-[#0d0d0f] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
