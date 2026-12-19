import React, { useState } from 'react';
import { ArrowLeft, Bot, Send } from 'lucide-react';
import type { Tournament } from '../../types';

interface AiAssistantViewProps {
  tournaments: Tournament[];
  aiConfigured: boolean | null;
  onBack: () => void;
}

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
  demo?: boolean;
}

const QUICK_PROMPTS = [
  'Which tournament should I join today?',
  'How are leaderboard points calculated?',
  'Explain deposit and withdrawal procedures',
  'How do I access my Room ID and Password?',
];

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({
  tournaments,
  aiConfigured,
  onBack,
}) => {
  const [language, setLanguage] = useState<'English' | 'Hindi' | 'Bengali'>('English');
  const [useDemoMode, setUseDemoMode] = useState(aiConfigured === false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      text: 'Hello! I am the FF ADDA Assistant. Ask me about tournament rules, Solo/Duo/Squad recommendations, room access, leaderboard scoring, or wallet procedures in English, Hindi, or Bengali. Note: I never approve payments or modify balances.',
    },
  ]);

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || busy) return;
    setInput('');
    setErrorMsg('');
    setMessages((prev) => [...prev, { role: 'user', text: prompt }]);
    setBusy(true);

    try {
      const resp = await fetch('/api/ai/player', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          language,
          useDemo: useDemoMode,
          context: {
            tournaments: tournaments.slice(0, 6).map((t) => ({
              title: t.title,
              mode: t.mode,
              map: t.mapName,
              entryType: t.entryType,
              prizePool: t.prizePool,
              status: t.status,
              slotsLeft: Math.max(0, t.maxSlots - t.filledSlots),
            })),
          },
        }),
      });
      const data = (await resp.json()) as {
        reply?: string;
        error?: string;
        demo?: boolean;
        configured?: boolean;
      };
      if (!resp.ok) {
        setErrorMsg(data.error || 'AI service unavailable right now.');
        if (data.configured === false) {
          setUseDemoMode(true);
        }
        return;
      }
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: data.reply || 'No response received.', demo: data.demo },
      ]);
    } catch {
      setErrorMsg('Unable to reach the assistant server. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="w-10 h-10 rounded-xl bg-[#111115] border border-zinc-800 flex items-center justify-center text-zinc-300 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-3xl font-display font-bold text-zinc-100">AI Smart Assistant</h1>
            <p className="text-xs text-zinc-400">
              Server-side powered · Read-only helper (never alters wallets or results).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#111115] border border-zinc-800 rounded-xl">
            {(['English', 'Hindi', 'Bengali'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setLanguage(lang)}
                className={`px-3 py-1 text-xs rounded-lg cursor-pointer ${
                  language === lang ? 'bg-orange-500 text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        </div>
      </div>

      {aiConfigured === false && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
          <span>
            Live AI server key is not configured. Using clearly labeled Demo Mode responses until enabled.
          </span>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={useDemoMode}
              onChange={(e) => setUseDemoMode(e.target.checked)}
              className="accent-orange-500"
            />
            <span>Demo Mode</span>
          </label>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp}
            type="button"
            onClick={() => void sendMessage(qp)}
            className="px-3 py-1.5 rounded-xl bg-[#111115] border border-zinc-800 hover:border-orange-500/40 text-xs text-zinc-300 cursor-pointer"
          >
            {qp}
          </button>
        ))}
      </div>

      <div className="bg-[#111115] border border-zinc-800 rounded-2xl flex flex-col h-[460px]">
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-orange-500 text-zinc-950 font-medium'
                    : 'bg-[#09090B] border border-zinc-800 text-zinc-200'
                }`}
              >
                {m.role === 'assistant' && (
                  <p className="text-[10px] text-[#A3FF12] font-semibold mb-1 inline-flex items-center gap-1">
                    <Bot className="w-3 h-3" />
                    {m.demo ? 'Demo Assistant' : 'FF Assistant'}
                  </p>
                )}
                <p>{m.text}</p>
              </div>
            </div>
          ))}
          {busy && (
            <p className="text-xs text-zinc-500 px-2">Thinking...</p>
          )}
        </div>

        {errorMsg && (
          <p className="mx-4 mb-2 text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
            {errorMsg}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="p-3 border-t border-zinc-800 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask in ${language}...`}
            className="flex-1 h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="h-10 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
};
