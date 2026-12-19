import React, { useState } from 'react';
import { ArrowLeft, ChevronDown, Send } from 'lucide-react';
import type { PublicProfile, SupportRequest } from '../../types';
import { buildTelegramUrl, FAQ_ITEMS, formatDateTime } from '../../lib/constants';
import { submitSupportTicket } from '../../lib/firestoreService';

interface SupportViewProps {
  profile: PublicProfile | null;
  tickets: SupportRequest[];
  whatsappNumber: string;
  whatsappMessage: string;
  onBack: () => void;
  onRequireAuth: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const SupportView: React.FC<SupportViewProps> = ({
  profile,
  tickets,
  whatsappNumber,
  whatsappMessage,
  onBack,
  onRequireAuth,
  onRefresh,
  onNotify,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [category, setCategory] = useState<SupportRequest['category']>('Tournament');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    try {
      await submitSupportTicket(profile, category, subject, message);
      setSubject('');
      setMessage('');
      await onRefresh();
      onNotify('Support ticket submitted.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to submit ticket.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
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
            <h1 className="text-3xl font-display font-bold text-zinc-100">Help Center &amp; Support</h1>
            <p className="text-xs text-zinc-400">FAQs, submit a ticket, or join our official Telegram Help Group.</p>
          </div>
        </div>

        <a
          href={buildTelegramUrl(whatsappNumber)}
          target="_blank"
          rel="noopener noreferrer"
          className="h-10 px-4 rounded-xl bg-[#229ED9] hover:bg-[#1e8ec4] text-white font-semibold text-xs inline-flex items-center gap-2"
        >
          <Send className="w-4 h-4" />
          Join Telegram Help Group
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 space-y-4">
          <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-3">
            <h2 className="text-2xl font-display font-bold text-zinc-100">Frequently Asked Questions</h2>
            <div className="divide-y divide-zinc-800">
              {FAQ_ITEMS.map((item, idx) => (
                <div key={item.q} className="py-3 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                    className="w-full flex items-center justify-between gap-2 text-left text-sm font-medium text-zinc-100 cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-zinc-500 transition-transform shrink-0 ${
                        openFaq === idx ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {openFaq === idx && (
                    <p className="text-xs text-zinc-400 leading-relaxed mt-2">{item.a}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-3.5"
        >
          <h2 className="text-2xl font-display font-bold text-zinc-100">Submit a Support Request</h2>
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportRequest['category'])}
              className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
            >
              <option value="Tournament">Tournament</option>
              <option value="Room Access">Room Access</option>
              <option value="Wallet">Wallet</option>
              <option value="Account">Account</option>
              <option value="Bug Report">Bug Report</option>
              <option value="Other">Other</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Subject</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of the issue"
              className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Details</span>
            <textarea
              required
              minLength={5}
              maxLength={1500}
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Include tournament title, Free Fire UID, or transaction reference if relevant..."
              className="w-full p-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100 resize-none"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="h-11 px-5 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs inline-flex items-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {busy ? 'Sending...' : profile ? 'Submit Ticket' : 'Sign In & Submit'}
          </button>
        </form>
      </div>

      {profile && (
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-800">
            <h2 className="text-lg font-display font-bold text-zinc-100">My Support History</h2>
          </div>
          {tickets.length === 0 ? (
            <p className="p-6 text-xs text-zinc-500">No tickets submitted yet.</p>
          ) : (
            <div className="divide-y divide-zinc-800">
              {tickets.map((t) => (
                <div key={t.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                    <span>
                      {t.category} · {formatDateTime(t.createdAt)}
                    </span>
                    <span className="text-orange-400 font-medium">{t.status}</span>
                  </div>
                  <p className="text-sm font-semibold text-zinc-100">{t.subject}</p>
                  <p className="text-xs text-zinc-400">{t.message}</p>
                  {t.adminReply && (
                    <p className="text-xs text-[#A3FF12] pt-1">Admin reply: {t.adminReply}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
