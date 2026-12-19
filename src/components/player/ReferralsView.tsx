import React, { useState } from 'react';
import { ArrowLeft, Copy, Check, Gift } from 'lucide-react';
import type { PublicProfile, ReferralRecord } from '../../types';
import { REFERRAL_MIN_DEPOSIT, formatCurrency, formatDateTime } from '../../lib/constants';
import { recordReferralByCode } from '../../lib/firestoreService';

interface ReferralsViewProps {
  profile: PublicProfile | null;
  referrals: ReferralRecord[];
  rewardAmount: number;
  onBack: () => void;
  onRequireAuth: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ReferralsView: React.FC<ReferralsViewProps> = ({
  profile,
  referrals,
  rewardAmount,
  onBack,
  onRequireAuth,
  onRefresh,
  onNotify,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!profile) return;
    try {
      await navigator.clipboard.writeText(profile.referralCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      onNotify('Copy failed.', 'error');
    }
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    try {
      await recordReferralByCode(profile, codeInput, rewardAmount);
      setCodeInput('');
      await onRefresh();
      onNotify(
        `Referral saved! When you deposit ${formatCurrency(REFERRAL_MIN_DEPOSIT)}+, your friend gets ${formatCurrency(rewardAmount)} (1-time).`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Referral failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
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
          <h1 className="text-3xl font-display font-bold text-zinc-100">Referrals</h1>
          <p className="text-xs text-zinc-400">
            Refer a friend → they deposit <strong className="text-zinc-200">{formatCurrency(REFERRAL_MIN_DEPOSIT)}+</strong> (approved) → you get{' '}
            <strong className="text-[#A3FF12]">{formatCurrency(rewardAmount)}</strong> bonus (1-time per friend).
          </p>
        </div>
      </div>

      {/* Clear 1-time Referral Rule Card */}
      <div className="bg-orange-500/10 border border-orange-500/35 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Gift className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold text-orange-200">
              Refer &amp; Earn: {formatCurrency(REFERRAL_MIN_DEPOSIT)}+ Deposit = {formatCurrency(rewardAmount)} Bonus (1-Time)
            </p>
            <p className="text-orange-200/85">
              Apnar bondhuke code share korun. Se jodi first time <strong>{formatCurrency(REFERRAL_MIN_DEPOSIT)} ba tar beshi deposit</strong> kore (Admin approve korle), apnar wallet-e auto <strong>{formatCurrency(rewardAmount)}</strong> credit hoye jabe. Eta ekta bondhur jonno <strong>1 bar</strong> pawa jabe.
            </p>
          </div>
        </div>
      </div>

      {profile ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-3">
            <p className="text-xs text-zinc-400">Your Unique Referral Code</p>
            <div className="flex items-center justify-between bg-[#09090B] border border-zinc-800 rounded-xl px-4 py-3">
              <span className="font-mono text-lg font-semibold text-[#A3FF12] tracking-wider">
                {profile.referralCode}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="h-9 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-[#A3FF12]" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="text-[11px] text-zinc-500">
              Self-referrals, repeat claims &amp; duplicate redemptions are blocked automatically.
            </p>
          </div>

          <form onSubmit={handleRedeem} className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-3">
            <p className="text-xs text-zinc-400">Have a Friend&apos;s Code?</p>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter referral code"
                className="flex-1 h-11 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm font-mono text-zinc-100"
              />
              <button
                type="submit"
                disabled={busy}
                className="h-11 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs cursor-pointer"
              >
                Apply
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-8 text-center space-y-3">
          <Gift className="w-8 h-8 text-orange-400 mx-auto" />
          <p className="text-sm text-zinc-300">Sign in to unlock your unique referral code.</p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="h-10 px-5 rounded-xl bg-orange-500 text-zinc-950 font-semibold text-xs cursor-pointer"
          >
            Sign In
          </button>
        </div>
      )}

      <div className="bg-[#111115] border border-zinc-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800">
          <h2 className="text-lg font-display font-bold text-zinc-100">Referral History</h2>
        </div>
        {referrals.length === 0 ? (
          <p className="p-6 text-xs text-zinc-500">No referrals recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-800 text-zinc-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Invited Player</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Reward</th>
                  <th className="py-2.5 px-4 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70 tabular-nums">
                {referrals.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 text-zinc-100">{r.referredIgn}</td>
                    <td className="py-2.5 px-4 text-orange-400">{r.status}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-[#A3FF12]">
                      {formatCurrency(r.rewardAmount)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-zinc-500">{formatDateTime(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
