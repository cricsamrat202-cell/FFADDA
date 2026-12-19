import React, { useState } from 'react';
import { BellRing, Send, Megaphone, Info, Trash2 } from 'lucide-react';
import { doc, deleteDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import type { Announcement, AppNotification, PrivateUser } from '../../types';
import { formatDateTime } from '../../lib/constants';
import { adminBroadcastNotification, logAudit } from '../../lib/firestoreService';

interface AdminBroadcastPanelProps {
  users: PrivateUser[];
  announcements?: Announcement[];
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
  announcements = [],
  onRefresh,
  onPlatformRefresh,
  onNotify,
}) => {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<AppNotification['category']>('announcement');
  const [alsoAnnounce, setAlsoAnnounce] = useState(true);
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDeleteAnnouncement = async (a: Announcement) => {
    setDeletingId(a.id);
    try {
      await deleteDoc(doc(db, 'announcements', a.id));
      await logAudit('config_action', 'Deleted Announcement', a.id, `Deleted announcement "${a.title}".`);
      setConfirmDeleteId(null);
      await Promise.all([onRefresh(), onPlatformRefresh()]);
      onNotify('Announcement deleted.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete announcement.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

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
        alsoAnnounce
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
                <option value="announcement">Announcement</option>
                <option value="room">Room Alert</option>
                <option value="match">Match Update</option>
                <option value="result">Results</option>
                <option value="wallet">Wallet / Bonus</option>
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

          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={alsoAnnounce}
              onChange={(e) => setAlsoAnnounce(e.target.checked)}
              className="accent-[#A3FF12] w-4 h-4"
            />
            <Megaphone className="w-3.5 h-3.5 text-orange-400" />
            Also post this message in Home Announcements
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

      {/* Published Announcements with Delete Option */}
      {announcements.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-zinc-800/80">
          <h3 className="text-lg font-display font-bold text-zinc-100">
            Published Announcements ({announcements.length})
          </h3>
          <div className="space-y-2.5">
            {announcements.map((a) => (
              <div
                key={a.id}
                className="bg-[#111115] border border-zinc-800 rounded-xl p-4 flex flex-wrap items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] text-orange-400">
                    {a.tag} · {formatDateTime(a.createdAt)}
                  </p>
                  <p className="text-sm font-semibold text-zinc-100">{a.title}</p>
                  <p className="text-xs text-zinc-400 mt-0.5 break-words">{a.body}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {confirmDeleteId === a.id ? (
                    <>
                      <button
                        type="button"
                        disabled={deletingId === a.id}
                        onClick={() => void handleDeleteAnnouncement(a)}
                        className="h-8 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold text-xs inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {deletingId === a.id ? 'Deleting...' : 'Yes, Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-8 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(a.id)}
                      className="h-8 px-3 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
