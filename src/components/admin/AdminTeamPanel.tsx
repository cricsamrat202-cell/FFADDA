import React, { useMemo, useState } from 'react';
import { ShieldCheck, UserPlus, Trash2, Copy, Check, Search, Crown, Link2 } from 'lucide-react';
import type { AdminRecord, PrivateUser, PublicProfile } from '../../types';
import { BOOTSTRAPPED_ADMIN_EMAIL, formatDateTime } from '../../lib/constants';
import { grantCoAdmin, revokeCoAdmin } from '../../lib/firestoreService';
import { auth } from '../../firebase';

interface AdminTeamPanelProps {
  admins: AdminRecord[];
  users: PrivateUser[];
  profiles: PublicProfile[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminTeamPanel: React.FC<AdminTeamPanelProps> = ({
  admins,
  users,
  profiles,
  onRefresh,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [manualUid, setManualUid] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const currentEmail = (auth.currentUser?.email || '').toLowerCase();
  const isOwner = currentEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
  const adminUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/admin` : 'https://ffadda.vercel.app/admin';

  const adminUidSet = useMemo(() => new Set(admins.map((a) => a.uid)), [admins]);
  const profileByUid = useMemo(() => new Map(profiles.map((p) => [p.uid, p])), [profiles]);

  const candidateUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => {
        if (!u?.uid) return false;
        if (adminUidSet.has(u.uid)) return false;
        if ((u.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) return false;
        if (!q) return true;
        const p = profileByUid.get(u.uid);
        return (
          (u.email || '').toLowerCase().includes(q) ||
          (u.displayName || '').toLowerCase().includes(q) ||
          (p?.ign || '').toLowerCase().includes(q) ||
          (p?.freeFireUid || '').includes(q) ||
          (u.uid || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 20);
  }, [users, search, adminUidSet, profileByUid]);

  const handleCopyAdminUrl = async () => {
    try {
      await navigator.clipboard.writeText(adminUrl);
      setCopiedLink(true);
      onNotify(`Admin Panel link copied: ${adminUrl}`, 'success');
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onNotify('Copy failed. Please copy the link manually.', 'info');
    }
  };

  const handleGrant = async (uid: string, email: string) => {
    const cleanUid = uid.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanUid || !cleanEmail) {
      onNotify('Please provide both UID and Email of your friend.', 'error');
      return;
    }
    setBusyUid(cleanUid);
    try {
      await grantCoAdmin(cleanUid, cleanEmail);
      setManualUid('');
      setManualEmail('');
      await onRefresh();
      onNotify(`${cleanEmail} is now a Co-Admin! They can open ${adminUrl}`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add Co-Admin.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleRevoke = async (uid: string, email: string) => {
    if (!isOwner) {
      onNotify('Only the Main Owner can remove a Co-Admin.', 'error');
      return;
    }
    setBusyUid(uid);
    try {
      await revokeCoAdmin(uid, email);
      setConfirmRemoveUid(null);
      await onRefresh();
      onNotify(`Removed Co-Admin access for ${email}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not remove Co-Admin.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-display font-bold text-zinc-100 flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-[#A3FF12]" />
          Co-Admins &amp; Shared Admin Panel
        </h2>
        <p className="text-xs text-zinc-400 mt-1">
          Add your trusted friend as a Co-Admin so both of you can log in and manage FF ADDA together. Only the Main Owner can remove Co-Admins.
        </p>
      </div>

      {/* Shareable /admin Link Card */}
      <div className="bg-[#111115] border border-[#A3FF12]/35 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-bold text-[#A3FF12] flex items-center gap-1.5">
            <Link2 className="w-3.5 h-3.5" />
            Admin Panel Link to Share with Your Friend
          </p>
          <p className="text-xs sm:text-sm font-mono text-zinc-100 break-all">{adminUrl}</p>
          <p className="text-[11px] text-zinc-400">
            First ask your friend to sign up on FF ADDA (with Google or verified Email). Then add them below and share this link!
          </p>
        </div>
        <button
          type="button"
          onClick={handleCopyAdminUrl}
          className="h-10 px-4 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copiedLink ? 'Copied!' : 'Copy Admin Link'}
        </button>
      </div>

      {/* Current Admin Team */}
      <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-3">
        <h3 className="text-base font-display font-bold text-zinc-100">
          Active Admin Team ({Math.max(1, admins.length)})
        </h3>
        <div className="divide-y divide-zinc-800">
          {/* Always show Main Owner row */}
          <div className="py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                <Crown className="w-4 h-4 text-orange-400 shrink-0" />
                {BOOTSTRAPPED_ADMIN_EMAIL}
                <span className="px-2 py-0.5 rounded bg-orange-500/20 text-orange-300 text-[10px] font-bold">
                  MAIN OWNER
                </span>
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Full control · Protected (cannot be removed)
              </p>
            </div>
          </div>

          {admins
            .filter((a) => (a.email || '').toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase())
            .map((a) => (
              <div key={a.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-zinc-100 flex items-center gap-2 break-all">
                    <ShieldCheck className="w-4 h-4 text-[#A3FF12] shrink-0" />
                    {a.email}
                    <span className="px-2 py-0.5 rounded bg-[#A3FF12]/15 text-[#A3FF12] text-[10px] font-bold">
                      CO-ADMIN
                    </span>
                  </p>
                  <p className="text-[11px] text-zinc-500 font-mono mt-0.5 break-all">
                    UID: {a.uid} · Added {formatDateTime(a.grantedAt)}
                  </p>
                </div>

                {isOwner && (
                  confirmRemoveUid === a.uid ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyUid === a.uid}
                        onClick={() => void handleRevoke(a.uid, a.email)}
                        className="h-8 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                      >
                        {busyUid === a.uid ? 'Removing...' : 'Confirm Remove'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveUid(null)}
                        className="h-8 px-3 rounded-lg bg-zinc-800 text-zinc-300 text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveUid(a.uid)}
                      className="h-8 px-3 rounded-lg bg-red-500/15 border border-red-500/40 hover:bg-red-500/25 text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  )
                )}
              </div>
            ))}

          {admins.filter((a) => (a.email || '').toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()).length === 0 && (
            <p className="pt-3 text-xs text-zinc-500">
              No friend Co-Admin added yet. Pick your friend below to give them Admin Panel access!
            </p>
          )}
        </div>
      </div>

      {/* Add Friend from Existing Players */}
      <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-display font-bold text-zinc-100 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-orange-400" />
            Add Friend as Co-Admin (1 Click)
          </h3>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search friend by Email, FF Name, or FF ID..."
            className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
          />
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-zinc-800/80 border border-zinc-800/80 rounded-xl bg-[#09090B]">
          {candidateUsers.length === 0 ? (
            <p className="p-4 text-xs text-zinc-500 text-center">
              No matching player found. Ask your friend to sign up first, then search again here.
            </p>
          ) : (
            candidateUsers.map((u) => {
              const p = profileByUid.get(u.uid);
              return (
                <div key={u.uid} className="p-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-zinc-100 truncate">
                      {p?.ign || u.displayName || 'Player'}
                    </p>
                    <p className="text-[11px] text-zinc-400 break-all">
                      {u.email || 'No email'} · FF ID: <span className="font-mono text-zinc-300">{p?.freeFireUid || '-'}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyUid === u.uid || !u.email}
                    onClick={() => void handleGrant(u.uid, u.email)}
                    className="h-9 px-3.5 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {busyUid === u.uid ? 'Adding...' : 'Make Admin'}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Manual UID + Email Add */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleGrant(manualUid, manualEmail);
        }}
        className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-3"
      >
        <h3 className="text-sm font-display font-bold text-zinc-200">
          Or Add Manually by Email &amp; Firebase UID
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="email"
            required
            value={manualEmail}
            onChange={(e) => setManualEmail(e.target.value)}
            placeholder="friend@gmail.com"
            className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
          />
          <input
            type="text"
            required
            value={manualUid}
            onChange={(e) => setManualUid(e.target.value)}
            placeholder="Friend's Firebase UID"
            className="h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm font-mono text-zinc-100"
          />
        </div>
        <button
          type="submit"
          disabled={Boolean(busyUid)}
          className="h-10 px-5 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] disabled:opacity-50 text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Add Co-Admin
        </button>
      </form>
    </div>
  );
};
