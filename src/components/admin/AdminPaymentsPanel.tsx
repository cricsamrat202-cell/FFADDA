import React, { useMemo, useState } from 'react';
import {
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Copy,
  ZoomIn,
  ExternalLink,
  X,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import type { PaymentStatus, TransactionRecord, WithdrawalRequest } from '../../types';
import { formatCurrency, formatDateTime } from '../../lib/constants';
import {
  adminDeleteDeposit,
  adminDeleteWithdrawal,
  adminReviewDeposit,
  adminReviewWithdrawal,
} from '../../lib/firestoreService';

interface AdminPaymentsPanelProps {
  transactions: TransactionRecord[];
  withdrawals: WithdrawalRequest[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const ALL_STATUSES: Array<'All' | PaymentStatus> = [
  'All',
  'Pending',
  'Under Review',
  'Approved',
  'Processing',
  'Paid',
  'Rejected',
  'Failed',
];

export const AdminPaymentsPanel: React.FC<AdminPaymentsPanelProps> = ({
  transactions,
  withdrawals,
  onRefresh,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'deposits' | 'withdrawals'>('deposits');
  const [statusFilter, setStatusFilter] = useState<'All' | PaymentStatus>('All');
  const [search, setSearch] = useState('');
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [refMap, setRefMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ src: string; title: string; utr: string } | null>(null);

  const deposits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((t) => t.type === 'deposit')
      .filter((t) => statusFilter === 'All' || t.status === statusFilter)
      .filter(
        (t) =>
          !q ||
          (t.userIgn || '').toLowerCase().includes(q) ||
          (t.utrOrRef || '').toLowerCase().includes(q) ||
          (t.paymentMethod || '').toLowerCase().includes(q)
      );
  }, [transactions, statusFilter, search]);

  const duplicateUtrCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of transactions) {
      if (t.type !== 'deposit') continue;
      const key = (t.utrOrRef || '').trim().toUpperCase();
      if (!key) continue;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [transactions]);

  const duplicateAlertCount = useMemo(() => {
    let count = 0;
    duplicateUtrCounts.forEach((v) => {
      if (v > 1) count += 1;
    });
    return count;
  }, [duplicateUtrCounts]);

  const filteredWithdrawals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return withdrawals
      .filter((w) => statusFilter === 'All' || w.status === statusFilter)
      .filter(
        (w) =>
          !q ||
          (w.userIgn || '').toLowerCase().includes(q) ||
          (w.payoutDetails || '').toLowerCase().includes(q) ||
          (w.payoutRef || '').toLowerCase().includes(q)
      );
  }, [withdrawals, statusFilter, search]);

  const {
    allDepositsCount,
    totalDeposits,
    totalWithdrawals,
    pendingDeposits,
    pendingWithdrawals,
    approvedCount,
    rejectedCount,
  } = useMemo(() => {
    let depCount = 0;
    let depSum = 0;
    let depPending = 0;
    let approved = 0;
    let rejected = 0;
    for (const d of transactions) {
      if (d.type !== 'deposit') continue;
      depCount += 1;
      depSum += Number(d.amount) || 0;
      if (d.status === 'Pending' || d.status === 'Under Review') depPending += 1;
      if (d.status === 'Approved' || d.status === 'Paid') approved += 1;
      if (d.status === 'Rejected' || d.status === 'Failed') rejected += 1;
    }
    let wdSum = 0;
    let wdPending = 0;
    for (const w of withdrawals) {
      wdSum += Number(w.amount) || 0;
      if (w.status === 'Pending' || w.status === 'Under Review') wdPending += 1;
      if (w.status === 'Approved' || w.status === 'Paid') approved += 1;
      if (w.status === 'Rejected' || w.status === 'Failed') rejected += 1;
    }
    return {
      allDepositsCount: depCount,
      totalDeposits: depSum,
      totalWithdrawals: wdSum,
      pendingDeposits: depPending,
      pendingWithdrawals: wdPending,
      approvedCount: approved,
      rejectedCount: rejected,
    };
  }, [transactions, withdrawals]);

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onNotify(`${label} copied.`, 'success');
    } catch {
      onNotify(`Could not copy ${label}.`, 'info');
    }
  };

  const handleDepositAction = async (tx: TransactionRecord, nextStatus: PaymentStatus) => {
    setBusyId(tx.id);
    try {
      await adminReviewDeposit(tx, nextStatus, remarksMap[tx.id] || '');
      await onRefresh();
      onNotify(`Deposit ${tx.utrOrRef} marked ${nextStatus}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleWithdrawalAction = async (w: WithdrawalRequest, nextStatus: PaymentStatus) => {
    setBusyId(w.id);
    try {
      await adminReviewWithdrawal(w, nextStatus, refMap[w.id] || w.payoutRef || '', remarksMap[w.id] || '');
      await onRefresh();
      onNotify(`Withdrawal for ${w.userIgn} marked ${nextStatus}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDeposit = async (tx: TransactionRecord) => {
    setBusyId(tx.id);
    try {
      await adminDeleteDeposit(tx);
      setConfirmDeleteId(null);
      await onRefresh();
      onNotify(`Deposit record (${tx.utrOrRef}) deleted.`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete deposit.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteWithdrawal = async (w: WithdrawalRequest) => {
    setBusyId(w.id);
    try {
      await adminDeleteWithdrawal(w);
      setConfirmDeleteId(null);
      await onRefresh();
      onNotify(`Withdrawal record for ${w.userIgn} deleted.`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete withdrawal.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-display font-bold text-zinc-100">Admin Payment Control Center</h2>
        <p className="text-xs text-zinc-400">
          Always cross-check the player's UTR / Transaction ID inside your UPI or bank app before clicking Approve & Credit. Screenshots are supporting proof only.
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Deposits', val: formatCurrency(totalDeposits), tone: 'text-zinc-100' },
          { label: 'Total Withdrawals', val: formatCurrency(totalWithdrawals), tone: 'text-zinc-100' },
          { label: 'Pending Deposits', val: String(pendingDeposits), tone: 'text-orange-400' },
          { label: 'Pending Withdrawals', val: String(pendingWithdrawals), tone: 'text-orange-400' },
          { label: 'Approved / Paid', val: String(approvedCount), tone: 'text-[#A3FF12]' },
          { label: 'Rejected / Failed', val: String(rejectedCount), tone: 'text-red-400' },
        ].map((s) => (
          <div key={s.label} className="bg-[#111115] border border-zinc-800 rounded-xl p-3.5">
            <p className="text-[11px] text-zinc-500">{s.label}</p>
            <p className={`text-xl font-display font-bold tabular-nums mt-0.5 ${s.tone}`}>{s.val}</p>
          </div>
        ))}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#111115] border border-zinc-800 rounded-xl">
          <button
            type="button"
            onClick={() => setSubTab('deposits')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
              subTab === 'deposits' ? 'bg-orange-500 text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Deposits ({allDepositsCount})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('withdrawals')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
              subTab === 'withdrawals' ? 'bg-orange-500 text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Withdrawals ({withdrawals.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | PaymentStatus)}
            className="h-9 px-3 rounded-xl bg-[#111115] border border-zinc-800 text-xs text-zinc-200 focus:outline-none"
          >
            {ALL_STATUSES.map((s) => (
              <option key={s} value={s}>
                Status: {s}
              </option>
            ))}
          </select>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player or UTR..."
              className="h-9 pl-8 pr-3 w-52 rounded-xl bg-[#111115] border border-zinc-800 text-xs text-zinc-100 focus:border-orange-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Duplicate UTR Alert */}
      {subTab === 'deposits' && duplicateAlertCount > 0 && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          <span>
            <strong>Duplicate UTR Alert:</strong> {duplicateAlertCount} UTR number(s) appear more than once in deposit history. Verify carefully before approving!
          </span>
        </div>
      )}

      {/* Lists */}
      {subTab === 'deposits' ? (
        deposits.length === 0 ? (
          <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
            No deposit requests match this filter.
          </div>
        ) : (
          <div className="space-y-3">
            {deposits.map((tx) => {
              const isDataImage = Boolean(tx.proofUrl && tx.proofUrl.startsWith('data:image/'));
              const isHttpsLink = Boolean(tx.proofUrl && tx.proofUrl.startsWith('https://'));
              const utrKey = (tx.utrOrRef || '').trim().toUpperCase();
              const isDupUtr = (duplicateUtrCounts.get(utrKey) || 0) > 1;
              return (
                <div
                  key={tx.id}
                  className={`bg-[#111115] border rounded-2xl p-4 space-y-3 ${
                    isDupUtr ? 'border-red-500/60' : 'border-zinc-800'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5 flex-1 min-w-[220px]">
                      <p className="text-[11px] text-zinc-500">
                        {tx.paymentMethod} · {tx.walletMode} · {formatDateTime(tx.createdAt)}
                      </p>
                      <h3 className="text-lg font-display font-bold text-zinc-100">
                        {tx.userIgn} ·{' '}
                        <span className="text-[#A3FF12] tabular-nums">{formatCurrency(tx.amount)}</span>
                      </h3>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-xs font-mono bg-[#09090B] border px-2.5 py-1 rounded-lg ${isDupUtr ? 'text-red-300 border-red-500/50' : 'text-zinc-300 border-zinc-800'}`}>
                          UTR: {tx.utrOrRef}
                        </span>
                        {isDupUtr && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-600 text-white inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            DUPLICATE UTR ({duplicateUtrCounts.get(utrKey)}x)
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => copyText(tx.utrOrRef, 'UTR')}
                          className="h-7 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          Copy UTR
                        </button>
                      </div>
                      {isHttpsLink && (
                        <a
                          href={tx.proofUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-orange-400 hover:underline inline-flex items-center gap-1 pt-0.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open submitted proof URL
                        </a>
                      )}
                    </div>

                    {/* Screenshot Thumbnail */}
                    <div className="flex items-start gap-3 shrink-0">
                      {isDataImage && tx.proofUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxImg({
                              src: tx.proofUrl || '',
                              title: `${tx.userIgn} · ${formatCurrency(tx.amount)}`,
                              utr: tx.utrOrRef,
                            })
                          }
                          className="group relative w-24 h-24 rounded-xl overflow-hidden border border-zinc-700 hover:border-orange-500 bg-black cursor-pointer shrink-0"
                          title="Click to inspect full screenshot"
                        >
                          <img
                            src={tx.proofUrl}
                            alt={`Proof for ${tx.utrOrRef}`}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <ZoomIn className="w-5 h-5 text-white" />
                          </div>
                        </button>
                      )}
                      <span
                        className={`text-xs font-semibold ${
                          tx.status === 'Approved' || tx.status === 'Paid'
                            ? 'text-[#A3FF12]'
                            : tx.status === 'Rejected' || tx.status === 'Failed'
                              ? 'text-red-400'
                              : 'text-orange-400'
                        }`}
                      >
                        {tx.status}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-800">
                    <input
                      type="text"
                      value={remarksMap[tx.id] ?? tx.remarks ?? ''}
                      onChange={(e) => setRemarksMap((p) => ({ ...p, [tx.id]: e.target.value }))}
                      placeholder="Admin remarks / verification note..."
                      className="flex-1 min-w-[200px] h-9 px-3 rounded-lg bg-[#09090B] border border-zinc-800 text-xs text-zinc-100 focus:border-orange-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busyId === tx.id || tx.status === 'Approved'}
                      onClick={() => handleDepositAction(tx, 'Under Review')}
                      className="h-9 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      Review
                    </button>
                    <button
                      type="button"
                      disabled={busyId === tx.id || tx.status === 'Approved' || tx.status === 'Paid'}
                      onClick={() => handleDepositAction(tx, 'Approved')}
                      className="h-9 px-3 rounded-lg bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-semibold text-xs inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve & Credit
                    </button>
                    <button
                      type="button"
                      disabled={busyId === tx.id || tx.status === 'Rejected' || tx.status === 'Approved'}
                      onClick={() => handleDepositAction(tx, 'Rejected')}
                      className="h-9 px-3 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>

                  {/* Delete row placed below Approve / Reject */}
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1.5 border-t border-zinc-800/60">
                    {confirmDeleteId === tx.id ? (
                      <>
                        <span className="text-[11px] text-red-300">Permanently delete this deposit record?</span>
                        <button
                          type="button"
                          disabled={busyId === tx.id}
                          onClick={() => handleDeleteDeposit(tx)}
                          className="h-8 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold text-xs inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Yes, Delete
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
                        disabled={busyId === tx.id}
                        onClick={() => setConfirmDeleteId(tx.id)}
                        className="h-8 px-3 rounded-lg bg-zinc-900 hover:bg-red-500/15 border border-zinc-800 hover:border-red-500/40 text-zinc-400 hover:text-red-300 text-xs inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Record
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : filteredWithdrawals.length === 0 ? (
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
          No withdrawal requests match this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredWithdrawals.map((w) => (
            <div key={w.id} className="bg-[#111115] border border-zinc-800 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <p className="text-[11px] text-zinc-500">
                    {w.payoutMethod} · {w.walletMode} · {formatDateTime(w.createdAt)}
                  </p>
                  <h3 className="text-lg font-display font-bold text-zinc-100">
                    {w.userIgn} ·{' '}
                    <span className="text-orange-400 tabular-nums">{formatCurrency(w.amount)}</span>
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono text-zinc-200 bg-[#09090B] border border-zinc-800 px-2.5 py-1 rounded-lg">
                      Pay to: {w.payoutDetails}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(w.payoutDetails, 'Payout details')}
                      className="h-7 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      Copy UPI / Details
                    </button>
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    w.status === 'Paid' || w.status === 'Approved'
                      ? 'text-[#A3FF12]'
                      : w.status === 'Rejected' || w.status === 'Failed'
                        ? 'text-red-400'
                        : 'text-orange-400'
                  }`}
                >
                  {w.status}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-zinc-800">
                <input
                  type="text"
                  value={refMap[w.id] ?? w.payoutRef ?? ''}
                  onChange={(e) => setRefMap((p) => ({ ...p, [w.id]: e.target.value }))}
                  placeholder="Your payout UTR / transaction reference..."
                  className="h-9 px-3 rounded-lg bg-[#09090B] border border-zinc-800 text-xs font-mono text-zinc-100 focus:border-orange-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={remarksMap[w.id] ?? w.rejectionReason ?? ''}
                  onChange={(e) => setRemarksMap((p) => ({ ...p, [w.id]: e.target.value }))}
                  placeholder="Note / rejection reason..."
                  className="h-9 px-3 rounded-lg bg-[#09090B] border border-zinc-800 text-xs text-zinc-100 focus:border-orange-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === w.id || w.status === 'Paid' || w.status === 'Rejected'}
                  onClick={() => handleWithdrawalAction(w, 'Processing')}
                  className="h-9 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 disabled:opacity-40 cursor-pointer"
                >
                  Mark Processing
                </button>
                <button
                  type="button"
                  disabled={busyId === w.id || w.status === 'Paid' || w.status === 'Rejected'}
                  onClick={() => handleWithdrawalAction(w, 'Paid')}
                  className="h-9 px-3 rounded-lg bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-semibold text-xs disabled:opacity-40 cursor-pointer"
                >
                  Mark Paid
                </button>
                <button
                  type="button"
                  disabled={busyId === w.id || w.status === 'Paid' || w.status === 'Rejected'}
                  onClick={() => handleWithdrawalAction(w, 'Rejected')}
                  className="h-9 px-3 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs disabled:opacity-40 cursor-pointer"
                >
                  Reject & Release Funds
                </button>
              </div>

              {/* Delete row placed below Approve / Reject */}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1.5 border-t border-zinc-800/60">
                {confirmDeleteId === w.id ? (
                  <>
                    <span className="text-[11px] text-red-300">Permanently delete this withdrawal record?</span>
                    <button
                      type="button"
                      disabled={busyId === w.id}
                      onClick={() => handleDeleteWithdrawal(w)}
                      className="h-8 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold text-xs inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Yes, Delete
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
                    disabled={busyId === w.id}
                    onClick={() => setConfirmDeleteId(w.id)}
                    className="h-8 px-3 rounded-lg bg-zinc-900 hover:bg-red-500/15 border border-zinc-800 hover:border-red-500/40 text-zinc-400 hover:text-red-300 text-xs inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Record
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Screenshot Inspection Lightbox */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImg(null)}
        >
          <div
            className="max-w-3xl w-full bg-[#111115] border border-zinc-700 rounded-2xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-zinc-100">{lightboxImg.title}</p>
                <p className="text-xs font-mono text-[#A3FF12]">UTR: {lightboxImg.utr}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxImg(null)}
                className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxImg.src}
              alt="Payment screenshot full preview"
              className="w-full max-h-[75vh] object-contain rounded-xl bg-black"
              referrerPolicy="no-referrer"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
              <span>Verify this UTR in your UPI / Bank app before approving.</span>
              <button
                type="button"
                onClick={() => copyText(lightboxImg.utr, 'UTR')}
                className="h-8 px-3 rounded-lg bg-orange-500 text-zinc-950 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy UTR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
