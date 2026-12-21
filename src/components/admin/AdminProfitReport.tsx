import React, { useMemo, useState } from 'react';
import { BarChart3, Download, TrendingDown, TrendingUp } from 'lucide-react';
import type { LeaderboardEntry, ReferralRecord, TransactionRecord, WithdrawalRequest } from '../../types';
import { downloadCsv, formatCurrency } from '../../lib/constants';

interface AdminProfitReportProps {
  transactions: TransactionRecord[];
  withdrawals: WithdrawalRequest[];
  leaderboards: LeaderboardEntry[];
  referrals: ReferralRecord[];
}

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export const AdminProfitReport: React.FC<AdminProfitReportProps> = ({
  transactions,
  withdrawals,
  leaderboards,
  referrals,
}) => {
  const [range, setRange] = useState<'today' | 'month' | 'all'>('all');

  const stats = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const minMs = range === 'today' ? startOfToday : range === 'month' ? startOfMonth : 0;

    let depositsIn = 0;
    let entryFeesIn = 0;
    let prizesTxOut = 0;
    let referralOut = 0;
    let signupOut = 0;
    let promoOut = 0;
    let refundsOut = 0;
    let withdrawalsOut = 0;

    for (const tx of transactions) {
      const ts = toMs(tx.createdAt);
      if (minMs > 0 && ts < minMs) continue;
      const amt = Number(tx.amount) || 0;
      const ok = tx.status === 'Approved' || tx.status === 'Paid';
      if (tx.type === 'deposit' && ok) depositsIn += amt;
      else if (tx.type === 'entry_fee' && tx.status !== 'Rejected' && tx.status !== 'Failed') entryFeesIn += amt;
      else if (tx.type === 'prize_win' && ok) prizesTxOut += amt;
      else if (tx.type === 'referral_bonus' && ok) referralOut += amt;
      else if (tx.type === 'signup_bonus' && ok) signupOut += amt;
      else if (tx.type === 'promo_bonus' && ok) promoOut += amt;
      else if (tx.type === 'refund' && ok) refundsOut += amt;
    }

    for (const w of withdrawals) {
      const ts = toMs(w.createdAt);
      if (minMs > 0 && ts < minMs) continue;
      if (w.status === 'Paid' || w.status === 'Approved') {
        withdrawalsOut += Number(w.amount) || 0;
      }
    }

    let leaderboardPrizeSum = 0;
    for (const row of leaderboards) {
      const ts = toMs(row.updatedAt);
      if (minMs > 0 && ts < minMs) continue;
      leaderboardPrizeSum += Number(row.prizeAwarded) || 0;
    }

    let referralPaidFallback = 0;
    for (const ref of referrals) {
      const ts = toMs(ref.createdAt);
      if (minMs > 0 && ts < minMs) continue;
      if (ref.status === 'Paid' || ref.status === 'Approved') {
        referralPaidFallback += Number(ref.rewardAmount) || 0;
      }
    }

    const totalPrizeCost = Math.max(prizesTxOut, leaderboardPrizeSum);
    const totalReferralCost = Math.max(referralOut, referralPaidFallback);
    const totalBonuses = totalReferralCost + signupOut + promoOut;
    const netMatchProfit = entryFeesIn - totalPrizeCost - totalBonuses - refundsOut;
    const netCashFlow = depositsIn - withdrawalsOut;

    return {
      depositsIn,
      withdrawalsOut,
      entryFeesIn,
      totalPrizeCost,
      totalReferralCost,
      signupOut,
      promoOut,
      refundsOut,
      totalBonuses,
      netMatchProfit,
      netCashFlow,
    };
  }, [transactions, withdrawals, leaderboards, referrals, range]);

  const maxBar = Math.max(
    1,
    stats.entryFeesIn,
    stats.totalPrizeCost,
    stats.totalBonuses,
    stats.refundsOut,
    stats.depositsIn,
    stats.withdrawalsOut
  );

  const handleExport = () => {
    downloadCsv(
      `ff-adda-profit-report-${range}.csv`,
      ['Metric', 'Amount (INR)'],
      [
        ['Range', range.toUpperCase()],
        ['Approved Deposits', stats.depositsIn.toFixed(2)],
        ['Paid Withdrawals', stats.withdrawalsOut.toFixed(2)],
        ['Net Cash Flow (Deposits - Withdrawals)', stats.netCashFlow.toFixed(2)],
        ['Entry Fees Collected', stats.entryFeesIn.toFixed(2)],
        ['Prize Distribution', stats.totalPrizeCost.toFixed(2)],
        ['Referral Bonuses', stats.totalReferralCost.toFixed(2)],
        ['Signup Bonuses', stats.signupOut.toFixed(2)],
        ['Promo Code Bonuses', stats.promoOut.toFixed(2)],
        ['Match Refunds', stats.refundsOut.toFixed(2)],
        ['Net Match Profit', stats.netMatchProfit.toFixed(2)],
      ]
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl font-display font-bold text-zinc-100 inline-flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-orange-400" />
            Profit &amp; Cash Report
          </h2>
          <p className="text-xs text-zinc-400">
            Track entry fee revenue, prize payouts, promo/referral bonuses, refunds, and net profit.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#111115] border border-zinc-800">
            {(
              [
                ['today', 'Today'],
                ['month', 'This Month'],
                ['all', 'All Time'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setRange(k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  range === k ? 'bg-orange-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="h-9 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Headline Profit Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className={`rounded-2xl border p-5 ${stats.netMatchProfit >= 0 ? 'bg-[#111115] border-[#A3FF12]/40' : 'bg-[#111115] border-red-500/40'}`}>
          <p className="text-xs text-zinc-400 inline-flex items-center gap-1.5">
            {stats.netMatchProfit >= 0 ? (
              <TrendingUp className="w-4 h-4 text-[#A3FF12]" />
            ) : (
              <TrendingDown className="w-4 h-4 text-red-400" />
            )}
            Net Match Profit (Fees − Prizes − Bonuses − Refunds)
          </p>
          <p className={`text-4xl font-display font-bold tabular-nums mt-1 ${stats.netMatchProfit >= 0 ? 'text-[#A3FF12]' : 'text-red-400'}`}>
            {formatCurrency(stats.netMatchProfit)}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#111115] p-5">
          <p className="text-xs text-zinc-400">Net Cash Flow (Approved Deposits − Paid Withdrawals)</p>
          <p className={`text-4xl font-display font-bold tabular-nums mt-1 ${stats.netCashFlow >= 0 ? 'text-orange-400' : 'text-red-400'}`}>
            {formatCurrency(stats.netCashFlow)}
          </p>
        </div>
      </div>

      {/* Breakdown Bars */}
      <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-zinc-200">Financial Breakdown</h3>
        {[
          { label: 'Approved Deposits (Cash In)', value: stats.depositsIn, color: 'bg-[#A3FF12]' },
          { label: 'Paid Withdrawals (Cash Out)', value: stats.withdrawalsOut, color: 'bg-red-400' },
          { label: 'Entry Fees Collected', value: stats.entryFeesIn, color: 'bg-orange-400' },
          { label: 'Prize Pool Distributed', value: stats.totalPrizeCost, color: 'bg-amber-400' },
          { label: 'Referral + Signup + Promo Bonuses', value: stats.totalBonuses, color: 'bg-purple-400' },
          { label: 'Match Refunds Issued', value: stats.refundsOut, color: 'bg-zinc-400' },
        ].map((item) => {
          const pct = Math.min(100, Math.round((item.value / maxBar) * 100));
          return (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300">{item.label}</span>
                <span className="font-mono font-semibold text-zinc-100 tabular-nums">
                  {formatCurrency(item.value)}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#09090B] border border-zinc-800 overflow-hidden">
                <div className={`h-full rounded-full ${item.color} transition-all`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Bonus Sub-totals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Referral Bonuses', val: stats.totalReferralCost },
          { label: 'Signup Bonuses', val: stats.signupOut },
          { label: 'Promo Code Bonuses', val: stats.promoOut },
          { label: 'Refunds Paid', val: stats.refundsOut },
        ].map((c) => (
          <div key={c.label} className="bg-[#111115] border border-zinc-800 rounded-xl p-3.5">
            <p className="text-[11px] text-zinc-500">{c.label}</p>
            <p className="text-xl font-display font-bold text-zinc-100 tabular-nums mt-0.5">
              {formatCurrency(c.val)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
