import React, { useEffect, useState } from 'react';
import { Ban, Plus, RefreshCw, Tag, Trash2, CheckCircle2, XCircle } from 'lucide-react';
import type { BlacklistedUid, PromoCode } from '../../types';
import { formatCurrency } from '../../lib/constants';
import {
  addBlacklistUidAdmin,
  deletePromoCodeAdmin,
  loadBlacklistAdmin,
  loadPromoCodesAdmin,
  removeBlacklistUidAdmin,
  savePromoCodeAdmin,
  togglePromoCodeAdmin,
} from '../../lib/firestoreService';

interface AdminPromoBlacklistPanelProps {
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminPromoBlacklistPanel: React.FC<AdminPromoBlacklistPanelProps> = ({ onNotify }) => {
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [blacklist, setBlacklist] = useState<BlacklistedUid[]>([]);
  const [loading, setLoading] = useState(false);

  const [code, setCode] = useState('');
  const [amount, setAmount] = useState('10');
  const [maxUses, setMaxUses] = useState('50');
  const [desc, setDesc] = useState('');
  const [savingPromo, setSavingPromo] = useState(false);

  const [banUid, setBanUid] = useState('');
  const [banReason, setBanReason] = useState('PC / Emulator / Hack');
  const [savingBan, setSavingBan] = useState(false);

  const refreshLists = async () => {
    setLoading(true);
    try {
      const [pList, bList] = await Promise.all([
        loadPromoCodesAdmin().catch(() => []),
        loadBlacklistAdmin().catch(() => []),
      ]);
      setPromos(pList);
      setBlacklist(bList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshLists();
  }, []);

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPromo(true);
    try {
      await savePromoCodeAdmin({
        code,
        amount: Number(amount),
        maxUses: Number(maxUses),
        description: desc,
      });
      setCode('');
      setDesc('');
      await refreshLists();
      onNotify('Promo code created!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create promo code.', 'error');
    } finally {
      setSavingPromo(false);
    }
  };

  const handleAddBan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBan(true);
    try {
      await addBlacklistUidAdmin(banUid, banReason);
      setBanUid('');
      await refreshLists();
      onNotify('Free Fire UID added to permanent blacklist.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not blacklist UID.', 'error');
    } finally {
      setSavingBan(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-3xl font-display font-bold text-zinc-100">Promo Codes &amp; UID Blacklist</h2>
          <p className="text-xs text-zinc-400">
            Create one-time bonus promo codes for players and permanently block cheater/PC Free Fire UIDs from registering.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshLists()}
          className="h-9 px-3.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Promo Codes Section */}
      <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-4">
        <h3 className="text-lg font-display font-bold text-zinc-100 inline-flex items-center gap-2">
          <Tag className="w-4 h-4 text-[#A3FF12]" />
          Promo Codes
        </h3>

        <form onSubmit={handleCreatePromo} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <input
            type="text"
            required
            value={code}
            maxLength={24}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
            placeholder="Code (e.g. FFADDA10)"
            className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-xs font-mono uppercase text-zinc-100"
          />
          <input
            type="number"
            required
            min={1}
            max={1000}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Bonus ₹"
            className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-xs font-mono text-zinc-100"
          />
          <input
            type="number"
            required
            min={1}
            max={10000}
            value={maxUses}
            onChange={(e) => setMaxUses(e.target.value)}
            placeholder="Max uses"
            className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-xs font-mono text-zinc-100"
          />
          <button
            type="submit"
            disabled={savingPromo}
            className="h-10 px-4 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {savingPromo ? 'Saving...' : 'Create Code'}
          </button>
          <input
            type="text"
            value={desc}
            maxLength={160}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Optional note (e.g. Sunday Giveaway)"
            className="sm:col-span-4 h-9 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-xs text-zinc-100"
          />
        </form>

        {promos.length === 0 ? (
          <p className="text-xs text-zinc-500 py-2">No promo codes created yet.</p>
        ) : (
          <div className="divide-y divide-zinc-800/80 text-xs">
            {promos.map((p) => (
              <div key={p.code} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm text-[#A3FF12]">{p.code}</span>
                    <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200 font-mono">
                      +{formatCurrency(p.amount)}
                    </span>
                    <span className={`text-[11px] font-semibold ${p.active ? 'text-[#A3FF12]' : 'text-red-400'}`}>
                      {p.active ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Used: {p.usedCount}/{p.maxUses}{p.description ? ` · ${p.description}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await togglePromoCodeAdmin(p.code, !p.active);
                      await refreshLists();
                      onNotify(`Promo ${p.code} ${!p.active ? 'activated' : 'paused'}.`, 'info');
                    }}
                    className="h-8 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {p.active ? <XCircle className="w-3.5 h-3.5 text-orange-400" /> : <CheckCircle2 className="w-3.5 h-3.5 text-[#A3FF12]" />}
                    {p.active ? 'Pause' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deletePromoCodeAdmin(p.code);
                      await refreshLists();
                      onNotify(`Promo ${p.code} deleted.`, 'info');
                    }}
                    className="p-2 rounded-lg text-red-400 hover:bg-red-500/10 cursor-pointer"
                    aria-label="Delete promo code"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Permanent UID Blacklist Section */}
      <div className="bg-[#111115] border border-red-500/25 rounded-2xl p-5 space-y-4">
        <h3 className="text-lg font-display font-bold text-zinc-100 inline-flex items-center gap-2">
          <Ban className="w-4 h-4 text-red-400" />
          Permanent Free Fire UID Blacklist
        </h3>

        <form onSubmit={handleAddBan} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            inputMode="numeric"
            required
            value={banUid}
            maxLength={20}
            onChange={(e) => setBanUid(e.target.value.replace(/\D/g, ''))}
            placeholder="Free Fire UID (digits only)"
            className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-red-500 focus:outline-none text-xs font-mono text-zinc-100"
          />
          <input
            type="text"
            value={banReason}
            maxLength={240}
            onChange={(e) => setBanReason(e.target.value)}
            placeholder="Reason (e.g. Hack / PC Player)"
            className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-red-500 focus:outline-none text-xs text-zinc-100"
          />
          <button
            type="submit"
            disabled={savingBan}
            className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Ban className="w-4 h-4" />
            {savingBan ? 'Blocking...' : 'Block UID'}
          </button>
        </form>

        {blacklist.length === 0 ? (
          <p className="text-xs text-zinc-500 py-2">No blacklisted Free Fire UIDs yet.</p>
        ) : (
          <div className="divide-y divide-zinc-800/80 text-xs">
            {blacklist.map((b) => (
              <div key={b.freeFireUid} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-bold text-red-300">{b.freeFireUid}</span>
                  <span className="text-zinc-400"> · {b.reason}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await removeBlacklistUidAdmin(b.freeFireUid);
                    await refreshLists();
                    onNotify(`Unblocked UID ${b.freeFireUid}.`, 'info');
                  }}
                  className="h-7 px-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 cursor-pointer"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
