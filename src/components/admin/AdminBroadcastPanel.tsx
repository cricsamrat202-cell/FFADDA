import React, { useState } from 'react';
import { BellRing, Send, Info } from 'lucide-react';
import type { AppNotification, PrivateUser } from '../../types';
import { adminBroadcastNotification } from '../../lib/firestoreService';

interface AdminBroadcastPanelProps {
  users: PrivateUser[];
  onRefresh: () => Promise<void>;
  onPlatformRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const TEMPLATES: Array<{
  label: string;
  category: AppNotification['category'];
  title: string;
  message: string;
}> = [
  {
    label: 'Room ID Live',
    category: 'room',
    title: 'Room ID & Password Live!',
    message: 'Custom room credentials are now unlocked in My Matches. Join fast before lobby closes!',
  },
  {
    label: 'Match Starting',
    category: 'match',
    title: 'Tournament Starting in 15 Min',
    message: 'Get ready! Check your slot number in My Matches and keep your exact Free Fire ID ready.',
  },
  {
    label: 'Results Out',
    category: 'result',
    title: 'Match Kills & Winners Published!',
    message: 'Check the Leaderboard now to see your kills, rank points, and winning prize.',
  },
  {
    label: 'Refer & Earn ₹5',
    category: 'wallet',
    title: 'Refer & Earn ₹5 Bonus!',
    message: 'Share your referral code! When your friend deposits ₹20+, you get ₹5 bonus automatically (1-time).',
  },
];

export const AdminBroadcastPanel: React.FC<AdminBroadcastPanelProps> = ({
  users,
  onRefresh,
  onPlatformRefresh,
  onNotify,
}) => {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<AppNotification['category']>('match');
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<string>('');

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (users.length === 0) {
      onNotify('No registered players found to notify.', 'error');
      return;
    }
    setSending(true);
    setLastResult('');
    try {
      const count = await adminBroadcastNotification(
        title,
        message,
        category,
        users.map((u) => u.uid),
        false
      );
      setLastResult(`Sent "${title.trim()}" to ${count} player(s).`);
      setTitle('');
      setMessage('');
      await Promise.all([onRefresh(), onPlatformRefresh()]);
      onNotify(`Broadcast notification sent to ${count} player(s)!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send broadcast.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-orange-400 font-semibold uppercase tracking-wider">Live Player Messaging</p>
        <h2 className="text-3xl font-display font-bold text-zinc-100">Broadcast Notification Center</h2>
        <p className="text-xs text-zinc-400">
          Send a single message to every player&apos;s phone alert banner &amp; in-app notification bell instantly.
        </p>
      </div>

      {/* Quick Templates */}
      <div className="flex flex-wrap gap-2">
        {TEMPLATES.map((tpl) => (
          <button
            key={tpl.label}
            type="button"
            onClick={() => {
              setTitle(tpl.title);
              setMessage(tpl.message);
              setCategory(tpl.category);
            }}
            className="h-9 px-3 rounded-xl bg-[#111115] border border-zinc-800 hover:border-orange-500/50 text-xs font-medium text-zinc-200 cursor-pointer transition-colors"
          >
            + {tpl.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        <form
          onSubmit={handleSend}
          className="lg:col-span-3 bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-display font-bold text-zinc-100 flex items-center gap-2">
              <BellRing className="w-4 h-4 text-[#A3FF12]" />
              Compose Broadcast
            </h3>
            <span className="text-xs font-mono text-[#A3FF12] bg-[#A3FF12]/10 border border-[#A3FF12]/30 px-2.5 py-1 rounded-lg">
              {users.length} player{users.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 block space-y-1">
              <span className="text-xs text-zinc-400">Notification Title *</span>
              <input
                required
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Tonight 9 PM Squad Tournament Live!"
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AppNotification['category'])}
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100"
              >
                <option value="room">Room Alert</option>
                <option value="match">Match Update</option>
                <option value="result">Results</option>
                <option value="wallet">Wallet / Bonus</option>
                <option value="announcement">General Alert</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Message *</span>
            <textarea
              required
              rows={4}
              maxLength={500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your message for all FF ADDA players..."
              className="w-full p-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
            />
            <span className="text-[10px] text-zinc-500">{message.length}/500 characters</span>
          </label>



          <button
            type="submit"
            disabled={sending || users.length === 0}
            className="h-11 px-6 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-sm inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {sending ? 'Sending to all players...' : `Send to All (${users.length}) Players`}
          </button>

          {lastResult && (
            <p className="text-xs text-[#A3FF12] bg-[#A3FF12]/10 border border-[#A3FF12]/30 rounded-xl px-3 py-2">
              {lastResult}
            </p>
          )}
        </form>

        {/* Live Phone Preview + Honest Technical Note */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-3">
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Phone Alert Preview</p>
            <div className="rounded-2xl bg-[#09090B] border border-zinc-700 p-3.5 flex items-start gap-3 shadow-lg">
              <img
                src="/pwa-192x192.png"
                alt="FF ADDA"
                className="w-9 h-9 rounded-xl border border-zinc-700 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-500">
                  <span className="font-semibold text-orange-400">FF ADDA</span>
                  <span>now</span>
                </div>
                <p className="text-xs font-bold text-zinc-100 truncate mt-0.5">
                  {title.trim() || 'Your Notification Title'}
                </p>
                <p className="text-[11px] text-zinc-400 leading-snug mt-0.5 line-clamp-3">
                  {message.trim() || 'Your broadcast message preview will appear on players’ phones here.'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 flex items-start gap-2.5 text-[11px] text-zinc-400 leading-relaxed">
            <Info className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
            <p>
              Every player immediately receives this in their <strong className="text-zinc-200">Notifications Bell</strong>. Players who tap <strong className="text-zinc-200">Allow Notifications</strong> also get a live OS/phone popup notification banner whenever FF ADDA is open in their browser or app.
            </p>
          </div>
        </div>
      </div>

    </div>
  );
};
