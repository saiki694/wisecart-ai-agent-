import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Bot, Loader2, Send, Trash2 } from 'lucide-react';
import { AIStatus, ChatMessage } from '../types';

interface AssistantPageProps {
  history: ChatMessage[];
  aiStatus: AIStatus;
  onSendMessage: (message: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
}

const SUGGESTED_QUESTIONS = [
  'What groceries do I currently have in my kitchen inventory and which ones expire soon?',
  'Compare my previous and latest grocery prices and tell me which items got more expensive.',
  'How much have I spent this month compared to my household budget?',
  'What items have we wasted most and how can we cut down food waste?',
  'Check my shopping list and tell me what else is running low in stock.',
];

export function AssistantPage({
  history,
  aiStatus,
  onSendMessage,
  onClearHistory,
}: AssistantPageProps) {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [history, isSending]);

  const handleSubmit = async (e?: React.FormEvent, overrideText?: string) => {
    if (e) e.preventDefault();
    const text = (overrideText ?? input).trim();
    if (!text || isSending) return;

    setErrorMsg('');
    if (!overrideText) setInput('');
    setIsSending(true);
    try {
      await onSendMessage(text);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not get a response from WISECART AI.');
      if (!overrideText) setInput(text);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-5 h-full flex flex-col">
      <div className="bg-white rounded-xl border border-slate-300 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight">WISECART AI Assistant</h1>
          <p className="text-sm text-slate-800 mt-1">
            Ask natural-language questions grounded in your saved inventory, purchases, price history, expenses, and waste logs.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span
            className={`text-sm font-semibold ${
              aiStatus.configured ? 'text-emerald-800' : 'text-red-800'
            }`}
          >
            {aiStatus.configured ? `Connected (${aiStatus.model})` : 'AI Connection Unavailable'}
          </span>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              disabled={isSending}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Clear Chat
            </button>
          )}
        </div>
      </div>

      {!aiStatus.configured && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3 text-amber-950">
          <AlertCircle className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold">Gemini AI connection is not configured</p>
            <p className="mt-0.5 text-amber-900">
              No server-side <code className="font-mono-tabular font-semibold">GEMINI_API_KEY</code> is set. Real AI responses are unavailable until the key is configured in your environment secrets.
            </p>
          </div>
        </div>
      )}

      {/* Conversation Area */}
      <div className="bg-white rounded-xl border border-slate-300 flex-1 flex flex-col min-h-[480px] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {history.length === 0 ? (
            <div className="max-w-2xl mx-auto py-8 space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#0B110E] text-emerald-400 flex items-center justify-center shrink-0">
                  <Bot className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-950">Ask anything about your household groceries</h2>
                  <p className="text-sm text-slate-800">
                    Answers read directly from your live database without inventing numbers or stock.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={isSending}
                    onClick={() => handleSubmit(undefined, q)}
                    className="text-left px-4 py-3 rounded-lg border border-slate-300 bg-[#F7FAF8] hover:bg-emerald-50 hover:border-emerald-700 text-sm font-medium text-slate-900 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            history.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-xl px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#0B110E] text-white font-medium'
                      : 'bg-[#F3F6F4] border border-slate-300 text-slate-950'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))
          )}

          {isSending && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#F3F6F4] border border-slate-300 text-sm font-semibold text-slate-900">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                Analyzing your saved household data...
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-300 text-sm font-medium text-red-900">
              {errorMsg}
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="p-4 border-t border-slate-200 bg-[#F8FAF9] flex items-center gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about stock levels, price hikes, budget, waste, or meal ideas..."
            disabled={isSending}
            className="flex-1 px-4 py-3 text-[15px] bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20"
          />
          <button
            type="submit"
            disabled={isSending || !input.trim()}
            className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
