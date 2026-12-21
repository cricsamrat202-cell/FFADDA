import React, { useEffect, useState } from 'react';
import { X, Clock, Users, Shield, Lock, Copy, Check, Trophy, Ban } from 'lucide-react';
import type { MatchRoom, PublicProfile, TeammateEntry, Tournament, Wallet } from '../../types';
import { formatCountdown, formatCurrency, formatDateTime } from '../../lib/constants';
import {
  cancelTournamentRegistration,
  fetchRoomCredentials,
  registerForTournament,
} from '../../lib/firestoreService';
import { SafeImage } from '../SafeImage';

interface TournamentDetailModalProps {
  tournament: Tournament | null;
  nowMs: number;
  profile: PublicProfile | null;
  wallet: Wallet | null;
  isRegistered: boolean;
  onClose: () => void;
  onRequireAuth: () => void;
  onEditProfile?: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const MANDATORY_MATCH_RULES: { match: RegExp; text: string }[] = [
  { match: /\b48\s*(?:lv|lvl|level)\b|\blevel\s*48\b/i, text: 'Minimum 48 LV required to join.' },
  { match: /\bryd(?:e|o)n\b/i, text: 'Ryden character is not allowed.' },
  { match: /\bdouble\s*vector\b/i, text: 'Double Vector is not allowed.' },
  { match: /\bpc\s*player|\bemulator/i, text: 'PC players / Emulators are not allowed.' },
  { match: /\bpov\b|screen\s*record/i, text: 'POV: Full match screen recording is required for any player issue/dispute.' },
];

export const TournamentDetailModal: React.FC<TournamentDetailModalProps> = ({
  tournament,
  nowMs,
  profile,
  wallet,
  isRegistered,
  onClose,
  onRequireAuth,
  onEditProfile,
  onRefresh,
  onNotify,
}) => {
  const [teamName, setTeamName] = useState('');
  const [teammates, setTeammates] = useState<TeammateEntry[]>([
    { ign: '', freeFireUid: '' },
    { ign: '', freeFireUid: '' },
    { ign: '', freeFireUid: '' },
  ]);
  const [busy, setBusy] = useState(false);
  const [room, setRoom] = useState<MatchRoom | null>(null);
  const [roomChecked, setRoomChecked] = useState(false);
  const [copiedField, setCopiedField] = useState<'id' | 'pw' | null>(null);

  useEffect(() => {
    setRoom(null);
    setRoomChecked(false);
    setTeamName('');
    setTeammates([
      { ign: '', freeFireUid: '' },
      { ign: '', freeFireUid: '' },
      { ign: '', freeFireUid: '' },
    ]);
    if (tournament && isRegistered) {
      fetchRoomCredentials(tournament.id).then((res) => {
        setRoom(res);
        setRoomChecked(true);
      });
    }
  }, [tournament?.id, isRegistered]);

  useEffect(() => {
    if (!tournament) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tournament, onClose]);

  if (!tournament) return null;

  const extraMandatoryRules = MANDATORY_MATCH_RULES.filter(
    (rule) => !rule.match.test(tournament.rules || '')
  ).map((rule) => rule.text);

  const available = Math.max(0, tournament.maxSlots - tournament.filledSlots);
  const matchType =
    tournament.matchType || ((tournament.mode as string) === 'Clash Squad' ? 'Clash Squad' : 'Full Map');
  const teamMode =
    tournament.mode === 'Solo' || tournament.mode === 'Duo' || tournament.mode === 'Squad'
      ? tournament.mode
      : 'Squad';

  const handleRegister = async () => {
    if (!profile || !wallet) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    try {
      const neededTeammates = teamMode === 'Duo' ? 1 : teamMode === 'Squad' ? 3 : 0;
      const selectedTeammates = teammates.slice(0, neededTeammates);
      await registerForTournament(tournament, profile, teamName, wallet, selectedTeammates);
      await onRefresh();
      onNotify(`Registered for ${tournament.title}!`, 'success');
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Registration failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      await cancelTournamentRegistration(tournament, profile.uid);
      await onRefresh();
      onNotify('Registration cancelled.', 'info');
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not cancel registration.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (val: string, field: 'id' | 'pw') => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      onNotify('Copy failed. Please copy manually.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full sm:max-w-xl max-h-[92vh] flex flex-col bg-[#111115] border border-zinc-800 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          aria-label="Close tournament details"
          className="absolute top-3 right-3 z-40 w-10 h-10 rounded-full bg-black/80 hover:bg-black border border-white/25 text-white flex items-center justify-center shadow-lg transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="overflow-y-auto flex-1 overscroll-contain">
          <div className="relative h-36 sm:h-44 w-full bg-zinc-950 overflow-hidden">
            {tournament.bannerUrl && (
              <img
                src={tournament.bannerUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover blur-2xl scale-125 opacity-55 pointer-events-none"
              />
            )}
            <SafeImage
              src={tournament.bannerUrl}
              alt={tournament.title}
              fallbackLabel={tournament.title}
              className="relative z-10 w-full h-full object-contain"
            />
            <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#111115] to-transparent z-20 pointer-events-none" />
          </div>

          <div className="px-5 pt-2 pb-5 space-y-5">
            <div className="space-y-1">
              <p className="text-xs text-zinc-300">
                <span className="text-amber-300 font-semibold">{matchType}</span> · {teamMode} · {tournament.mapName} · {tournament.status}
              </p>
              <h2 className="text-xl sm:text-2xl font-display font-bold tracking-wide text-zinc-100 leading-snug break-words">
                {tournament.title}
              </h2>
            </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-b border-zinc-800 pb-4">
            <div>
              <p className="text-zinc-500">Prize Pool</p>
              <p className="font-mono font-semibold text-base text-orange-400 tabular-nums mt-0.5">
                {formatCurrency(tournament.prizePool)}
              </p>
            </div>
            <div>
              <p className="text-zinc-500">Entry</p>
              <p className="font-mono font-semibold text-base text-zinc-100 tabular-nums mt-0.5">
                {tournament.entryType === 'Free' ? 'Free' : formatCurrency(tournament.entryFee)}
              </p>
            </div>
            <div>
              <p className="text-zinc-500">Per Kill</p>
              <p className="font-mono font-semibold text-base text-zinc-100 tabular-nums mt-0.5">
                {formatCurrency(tournament.perKillReward)}
              </p>
            </div>
            <div>
              <p className="text-zinc-500">Slots</p>
              <p className="font-mono font-semibold text-base text-zinc-100 tabular-nums mt-0.5">
                {tournament.filledSlots}/{tournament.maxSlots}
              </p>
            </div>
          </div>

          {((tournament.firstPrize ?? 0) > 0 || (tournament.secondPrize ?? 0) > 0 || (tournament.thirdPrize ?? 0) > 0) && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl bg-orange-500/10 border border-orange-500/35 px-3 py-2.5 flex items-center gap-2.5">
                <Trophy className="w-4 h-4 text-orange-400 shrink-0" />
                <div>
                  <p className="text-[10px] text-orange-300 font-semibold">1st Prize</p>
                  <p className="font-mono font-bold text-sm text-zinc-100 tabular-nums">
                    {formatCurrency(tournament.firstPrize ?? 0)}
                  </p>
                </div>
              </div>
              <div className="rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2.5 flex items-center gap-2.5">
                <Trophy className="w-4 h-4 text-zinc-300 shrink-0" />
                <div>
                  <p className="text-[10px] text-zinc-400 font-semibold">2nd Prize</p>
                  <p className="font-mono font-bold text-sm text-zinc-100 tabular-nums">
                    {formatCurrency(tournament.secondPrize ?? 0)}
                  </p>
                </div>
              </div>
              {(tournament.thirdPrize ?? 0) > 0 && (
                <div className="rounded-xl bg-amber-900/20 border border-amber-700/40 px-3 py-2.5 flex items-center gap-2.5 col-span-2 sm:col-span-1">
                  <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                  <div>
                    <p className="text-[10px] text-amber-300 font-semibold">3rd Prize</p>
                    <p className="font-mono font-bold text-sm text-zinc-100 tabular-nums">
                      {formatCurrency(tournament.thirdPrize ?? 0)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-400 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-orange-400" />
              Starts: {formatDateTime(tournament.matchStartAt)} ({formatCountdown(tournament.matchStartAt, nowMs)})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-4 h-4 text-zinc-400" />
              {available} slots open
            </span>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-zinc-200 flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-orange-400" />
              Tournament Rules
            </h3>
            {tournament.rules && (
              <p className="text-xs text-zinc-400 leading-relaxed whitespace-pre-line">
                {tournament.rules}
              </p>
            )}
            {extraMandatoryRules.length > 0 && (
              <ul className="rounded-xl bg-[#09090B] border border-zinc-800 p-3 space-y-1.5">
                {extraMandatoryRules.map((ruleText) => (
                  <li key={ruleText} className="text-xs text-zinc-200 flex items-start gap-2 leading-snug">
                    <Ban className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                    <span>{ruleText}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl bg-[#09090B] border border-zinc-800 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#A3FF12]" />
                Custom Room Credentials
              </p>
              <span className="text-[11px] text-zinc-500 tabular-nums">
                Reveal: {formatCountdown(tournament.roomRevealAt, nowMs)}
              </span>
            </div>

            {!isRegistered ? (
              <p className="text-xs text-zinc-500">
                Room ID and Password are restricted server-side to confirmed registered players only.
              </p>
            ) : !roomChecked ? (
              <p className="text-xs text-zinc-500">Checking room access...</p>
            ) : room && room.isVisible && room.roomId ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex items-center justify-between bg-[#111115] border border-zinc-800 rounded-lg px-3 py-2">
                  <div>
                    <p className="text-[10px] text-zinc-500">Room ID</p>
                    <p className="font-mono text-sm text-[#A3FF12] tabular-nums">{room.roomId}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(room.roomId, 'id')}
                    className="p-2 rounded-lg hover:bg-zinc-800 text-zinc-300 cursor-pointer"
                    aria-label="Copy Room ID"
                  >
                    {copiedField === 'id' ? <Check className="w-4 h-4 text-[#A3FF12]" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <div className="flex items-center justify-between bg-[#111115] border border-zinc-800 rounded-lg px-3 py-2">
                  <div>
                    <p className="text-[10px] text-zinc-500">Password</p>
                    <p className="font-mono text-sm text-orange-400 tabular-nums">{room.roomPassword}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(room.roomPassword, 'pw')}
                    className="p-2 rounded-lg hover:bg-zinc-800 text-zinc-300 cursor-pointer"
                    aria-label="Copy Room Password"
                  >
                    {copiedField === 'pw' ? <Check className="w-4 h-4 text-[#A3FF12]" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-zinc-400">
                Room credentials have not been published by the Admin yet. Check back before match start.
              </p>
            )}
          </div>

          {!isRegistered && tournament.status === 'Upcoming' && available > 0 && (
            <div className="space-y-3 pt-1">
              {teamMode !== 'Solo' && (
                <div className="space-y-2.5 rounded-xl bg-[#09090B] border border-zinc-800 p-3">
                  <label className="block space-y-1">
                    <span className="text-xs text-zinc-400">{teamMode} Team Name (optional)</span>
                    <input
                      type="text"
                      value={teamName}
                      maxLength={60}
                      onChange={(e) => setTeamName(e.target.value)}
                      placeholder="e.g. Phoenix Esports"
                      className="w-full h-9 px-3 rounded-lg bg-[#111115] border border-zinc-800 focus:border-orange-500 focus:outline-none text-xs text-zinc-100"
                    />
                  </label>

                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold text-zinc-300">
                      Teammate Details ({teamMode === 'Duo' ? '1 Player' : 'Up to 3 Players'}, optional)
                    </p>
                    {Array.from({ length: teamMode === 'Duo' ? 1 : 3 }).map((_, idx) => (
                      <div key={idx} className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={teammates[idx]?.ign || ''}
                          maxLength={40}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTeammates((prev) => prev.map((m, i) => (i === idx ? { ...m, ign: val } : m)));
                          }}
                          placeholder={`Player ${idx + 2} IGN`}
                          className="w-full h-9 px-2.5 rounded-lg bg-[#111115] border border-zinc-800 focus:border-orange-500 focus:outline-none text-xs text-zinc-100"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={teammates[idx]?.freeFireUid || ''}
                          maxLength={20}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, '');
                            setTeammates((prev) => prev.map((m, i) => (i === idx ? { ...m, freeFireUid: val } : m)));
                          }}
                          placeholder={`Player ${idx + 2} FF UID`}
                          className="w-full h-9 px-2.5 rounded-lg bg-[#111115] border border-zinc-800 focus:border-orange-500 focus:outline-none text-xs font-mono text-zinc-100"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {profile && (
                <div className="rounded-xl bg-[#09090B] border border-zinc-800 px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 text-[11px]">
                    <p className="text-zinc-400">Joining with your FF Name &amp; Game ID:</p>
                    <p className="text-zinc-100 font-semibold truncate mt-0.5">
                      {profile.ign}{' '}
                      <span className="text-zinc-500 font-normal">·</span>{' '}
                      <span className="font-mono text-[#A3FF12]">FF ID: {profile.freeFireUid}</span>
                    </p>
                  </div>
                  {onEditProfile && (
                    <button
                      type="button"
                      onClick={onEditProfile}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-semibold text-orange-300 shrink-0 cursor-pointer"
                    >
                      Edit
                    </button>
                  )}
                </div>
              )}

              {tournament.entryType === 'Paid' && (
                <p className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-[#A3FF12] shrink-0" />
                  Entry fee deducts from your Available Wallet balance. Auto-refunded if the match is cancelled.
                </p>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleRegister}
                className="w-full h-12 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-sm transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busy
                  ? 'Confirming slot...'
                  : profile
                    ? `Confirm Registration (${tournament.entryType === 'Free' ? 'Free' : formatCurrency(tournament.entryFee)})`
                    : 'Sign In to Register'}
              </button>
            </div>
          )}

          {isRegistered && tournament.status === 'Upcoming' && (
            <button
              type="button"
              disabled={busy}
              onClick={handleCancel}
              className="w-full h-10 rounded-xl bg-zinc-900 hover:bg-red-950/60 border border-zinc-800 hover:border-red-500/40 text-xs font-semibold text-red-400 transition-colors cursor-pointer"
            >
              {busy ? 'Cancelling...' : 'Cancel Registration'}
            </button>
          )}
        </div>
        </div>
      </div>
    </div>
  );
};
