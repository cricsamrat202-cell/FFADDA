import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  writeBatch,
  serverTimestamp,
  increment,
} from 'firebase/firestore';
import { db, auth, OperationType, handleFirestoreError } from '../firebase';
import {
  ASSETS,
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_DEPOSIT_NOTE,
  DEFAULT_REFERRAL_REWARD,
  DEFAULT_UPI_ID,
  DEFAULT_UPI_PAYEE,
  DEFAULT_UPI_QR_URL,
  LEGACY_UPI_IDS,
  DEFAULT_WHATSAPP_MESSAGE,
  DEFAULT_WHATSAPP_NUMBER,
  REFERRAL_MIN_DEPOSIT,
  SIGNUP_BONUS_AMOUNT,
  getPlacementPoints,
  makeReferralCode,
  sanitizeId,
} from './constants';
import type {
  AdminRecord,
  AppNotification,
  BannerSlideItem,
  BlacklistedUid,
  LeaderboardEntry,
  MatchRoom,
  PaymentStatus,
  PlatformConfig,
  PrivateUser,
  PromoCode,
  PublicProfile,
  QuizEntry,
  QuizStatus,
  QuizTournament,
  ReferralRecord,
  SecurityAuditLog,
  SecurityScanReport,
  SupportRequest,
  TeammateEntry,
  Tournament,
  TournamentRegistration,
  TransactionRecord,
  Wallet,
  WithdrawalRequest,
} from '../types';

export function isUserAdminEmail(email?: string | null, emailVerified?: boolean): boolean {
  return Boolean(
    email &&
      emailVerified &&
      email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
}

// Lightweight client-side TTL cache to slash Firestore reads under 10k+ concurrent traffic
const publicCache: {
  tournaments?: { data: Tournament[]; expiresAt: number };
  leaderboard?: { data: LeaderboardEntry[]; expiresAt: number };
  config?: { data: PlatformConfig; expiresAt: number };
  banners?: { data: BannerSlideItem[]; expiresAt: number };
} = {};

export function invalidatePublicCache(): void {
  delete publicCache.tournaments;
  delete publicCache.leaderboard;
  delete publicCache.config;
  delete publicCache.banners;
}

export function getEffectiveSignupBonus(config?: Partial<PlatformConfig> | null): number {
  if (!config) return SIGNUP_BONUS_AMOUNT;
  if (config.signupBonusEnabled === false) return 0;
  const raw = config.signupBonusAmount;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.min(500, Math.round(raw)));
  }
  return SIGNUP_BONUS_AMOUNT;
}

type EnsureUserResult = {
  publicProfile: PublicProfile;
  privateUser: PrivateUser;
  wallet: Wallet;
  isAdmin: boolean;
  signupBonusAwarded?: boolean;
  signupBonusAmount?: number;
};

const inFlightEnsure = new Map<string, Promise<EnsureUserResult>>();

export function ensureUserDocuments(user: {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  phoneNumber?: string | null;
}): Promise<EnsureUserResult> {
  const existing = inFlightEnsure.get(user.uid);
  if (existing) return existing;
  const run = ensureUserDocumentsInternal(user).finally(() => {
    inFlightEnsure.delete(user.uid);
  });
  inFlightEnsure.set(user.uid, run);
  return run;
}

async function ensureUserDocumentsInternal(user: {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  phoneNumber?: string | null;
}): Promise<EnsureUserResult> {
  const uid = user.uid;
  const email = user.email || '';
  const phone = (user.phoneNumber || '').slice(0, 24);
  const name = (
    user.displayName ||
    (email ? email.split('@')[0] : '') ||
    (phone ? `Player${phone.replace(/\D/g, '').slice(-4)}` : 'Player')
  ).slice(0, 80);
  const bootstrappedAdmin = isUserAdminEmail(email, user.emailVerified);

  const publicRef = doc(db, 'public_profiles', uid);
  const privateRef = doc(db, 'users', uid);
  const walletRef = doc(db, 'wallets', uid);
  const adminRef = doc(db, 'admins', uid);

  const readCoreDocs = async () => {
    const [pRes, uRes, wRes, aRes] = await Promise.allSettled([
      getDoc(publicRef),
      getDoc(privateRef),
      getDoc(walletRef),
      getDoc(adminRef),
    ]);
    return { pRes, uRes, wRes, aRes };
  };

  let { pRes, uRes, wRes, aRes } = await readCoreDocs();
  if (pRes.status === 'rejected' || uRes.status === 'rejected' || wRes.status === 'rejected') {
    try {
      await auth.currentUser?.getIdToken(true);
    } catch {
      // ignore token refresh failure
    }
    await new Promise((r) => setTimeout(r, 350));
    ({ pRes, uRes, wRes, aRes } = await readCoreDocs());
  }

  if (pRes.status === 'rejected') {
    handleFirestoreError(pRes.reason, OperationType.GET, `public_profiles/${uid}`);
  }
  if (uRes.status === 'rejected') {
    handleFirestoreError(uRes.reason, OperationType.GET, `users/${uid}`);
  }
  if (wRes.status === 'rejected') {
    handleFirestoreError(wRes.reason, OperationType.GET, `wallets/${uid}`);
  }

  const publicSnap = pRes.value;
  const privateSnap = uRes.value;
  const walletSnap = wRes.value;
  const adminSnap = aRes.status === 'fulfilled' ? aRes.value : null;

  let pendingSignup: { ign?: string; freeFireUid?: string } = {};
  try {
    const raw = sessionStorage.getItem('ff_adda_pending_signup');
    if (raw) {
      const parsed = JSON.parse(raw) as { ign?: string; freeFireUid?: string };
      pendingSignup = parsed || {};
      sessionStorage.removeItem('ff_adda_pending_signup');
    }
  } catch {
    // ignore storage parse failures
  }

  let publicProfile: PublicProfile;
  if (!publicSnap.exists()) {
    const rawIgn = (pendingSignup.ign || name).trim();
    const cleaned = (pendingSignup.ign ? rawIgn : rawIgn.replace(/[^a-zA-Z0-9 _-]/g, '')).trim().slice(0, 40);
    const cleanIgn = cleaned.length >= 2 ? cleaned : 'FFPlayer';
    const numericSeed = String(Math.abs(uid.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % 900000000 + 100000000);
    const validPendingUid =
      pendingSignup.freeFireUid && /^[0-9]{5,20}$/.test(pendingSignup.freeFireUid)
        ? pendingSignup.freeFireUid
        : undefined;
    publicProfile = {
      uid,
      ign: cleanIgn,
      freeFireUid: validPendingUid || numericSeed,
      avatarUrl: ASSETS.defaultAvatar,
      referralCode: makeReferralCode(cleanIgn, uid),
      matchesPlayed: 0,
      totalKills: 0,
      totalWins: 0,
      accountStatus: 'active',
    };
    try {
      await setDoc(publicRef, {
        ...publicProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `public_profiles/${uid}`);
    }
  } else {
    publicProfile = publicSnap.data() as PublicProfile;
  }

  let privateUser: PrivateUser;
  if (!privateSnap.exists()) {
    privateUser = {
      uid,
      displayName: (publicProfile.ign || name).slice(0, 80),
      email,
      phone,
      role: bootstrappedAdmin ? 'admin' : 'player',
      payoutMethod: 'Demo Payout',
      payoutHandle: '',
      accountStatus: 'active',
    };
    try {
      await setDoc(privateRef, {
        ...privateUser,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
    }
  } else {
    privateUser = privateSnap.data() as PrivateUser;
    if (phone && !privateUser.phone) {
      privateUser = { ...privateUser, phone };
      try {
        await updateDoc(privateRef, { phone, updatedAt: serverTimestamp() });
      } catch {
        // non-fatal sync
      }
    }
  }

  let wallet: Wallet;
  let signupBonusAwarded = false;
  let signupBonusAmount = 0;
  if (!walletSnap.exists()) {
    const [liveConfig, priorTxSnap] = await Promise.all([
      loadPlatformConfig(true),
      getDocs(query(collection(db, 'transactions'), where('userId', '==', uid), limit(25))).catch(() => null),
    ]);
    const bonusAlreadyClaimed = Boolean(
      priorTxSnap && priorTxSnap.docs.some((d) => (d.data() as { type?: string }).type === 'signup_bonus')
    );
    const bonusAmount = bonusAlreadyClaimed ? 0 : getEffectiveSignupBonus(liveConfig);
    wallet = {
      userId: uid,
      availableBalance: bonusAmount,
      winningBalance: 0,
      reservedBalance: 0,
      currency: 'INR',
      mode: 'LIVE',
    };
    try {
      const batch = writeBatch(db);
      batch.set(walletRef, {
        ...wallet,
        updatedAt: serverTimestamp(),
      });
      if (bonusAmount > 0) {
        batch.set(doc(db, 'transactions', `signup_bonus_${uid}`), {
          userId: uid,
          userIgn: publicProfile.ign.slice(0, 40),
          type: 'signup_bonus',
          amount: bonusAmount,
          status: 'Paid',
          paymentMethod: 'Signup Bonus',
          utrOrRef: 'SIGNUP_BONUS',
          remarks: `Welcome ₹${bonusAmount} automatic signup bonus added directly to Deposit balance`,
          walletMode: 'LIVE',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      if (bonusAmount > 0) {
        signupBonusAwarded = true;
        signupBonusAmount = bonusAmount;
        await sendUserNotification(
          uid,
          `Welcome Bonus ₹${bonusAmount} Added!`,
          `₹${bonusAmount} automatic signup bonus has been added directly to your Deposit balance. Join any tournament now!`,
          'wallet'
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `wallets/${uid}`);
    }
  } else {
    wallet = walletSnap.data() as Wallet;
    // One-time automatic backfill if wallet was created at ₹0 during the earlier rules bug
    if (
      (wallet.availableBalance || 0) === 0 &&
      (wallet.winningBalance || 0) === 0 &&
      (wallet.reservedBalance || 0) === 0
    ) {
      try {
        const [liveConfig, priorTxSnap] = await Promise.all([
          loadPlatformConfig(true),
          getDocs(query(collection(db, 'transactions'), where('userId', '==', uid), limit(25))).catch(() => null),
        ]);
        const bonusAlreadyClaimed = Boolean(
          priorTxSnap && priorTxSnap.docs.some((d) => (d.data() as { type?: string }).type === 'signup_bonus')
        );
        const bonusAmount = bonusAlreadyClaimed ? 0 : getEffectiveSignupBonus(liveConfig);
        if (bonusAmount > 0 && priorTxSnap) {
          const batch = writeBatch(db);
          batch.update(walletRef, {
            availableBalance: bonusAmount,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'transactions', `signup_bonus_${uid}`), {
            userId: uid,
            userIgn: publicProfile.ign.slice(0, 40),
            type: 'signup_bonus',
            amount: bonusAmount,
            status: 'Paid',
            paymentMethod: 'Signup Bonus',
            utrOrRef: 'SIGNUP_BONUS',
            remarks: `Welcome ₹${bonusAmount} automatic signup bonus added directly to Deposit balance`,
            walletMode: wallet.mode || 'LIVE',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          wallet = { ...wallet, availableBalance: bonusAmount };
          signupBonusAwarded = true;
          signupBonusAmount = bonusAmount;
          await sendUserNotification(
            uid,
            `Welcome Bonus ₹${bonusAmount} Added!`,
            `₹${bonusAmount} automatic signup bonus has been added directly to your Deposit balance. Join any tournament now!`,
            'wallet'
          );
        }
      } catch {
        // non-fatal if already claimed or bonus disabled
      }
    }
  }

  const isAdmin = bootstrappedAdmin || Boolean(adminSnap?.exists()) || privateUser.role === 'admin';
  if (bootstrappedAdmin && !adminSnap?.exists()) {
    try {
      await setDoc(adminRef, {
        uid,
        email,
        grantedAt: serverTimestamp(),
        grantedBy: 'bootstrap',
      });
    } catch {
      // ignore if already synced
    }
  }

  return { publicProfile, privateUser, wallet, isAdmin, signupBonusAwarded, signupBonusAmount };
}

export async function logAudit(
  category: SecurityAuditLog['category'],
  action: string,
  targetId: string,
  summary: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await setDoc(doc(db, 'security_audit_logs', logId), {
      actorId: user.uid,
      actorEmail: user.email || 'unknown',
      category,
      action: action.slice(0, 120),
      targetId: sanitizeId(targetId) || 'system',
      summary: summary.slice(0, 600),
      ...(metadata ? { metadata } : {}),
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-fatal for secondary logging
  }
}

export async function sendUserNotification(
  userId: string,
  title: string,
  message: string,
  category: AppNotification['category']
): Promise<void> {
  const id = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      userId,
      title: title.slice(0, 100),
      message: message.slice(0, 500),
      category,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // silently ignore secondary notification failures
  }
}

export async function updateProfileInfo(
  uid: string,
  updates: { ign: string; freeFireUid: string; displayName: string; phone: string; payoutMethod: string; payoutHandle: string }
): Promise<void> {
  const cleanIgn = updates.ign.trim().slice(0, 40);
  const cleanUid = updates.freeFireUid.replace(/\D/g, '').slice(0, 20);
  if (cleanIgn.length < 2) throw new Error('In-game name must be at least 2 characters.');
  if (cleanUid.length < 5) throw new Error('Free Fire UID must be 5 to 20 digits.');

  try {
    await Promise.all([
      updateDoc(doc(db, 'public_profiles', uid), {
        ign: cleanIgn,
        freeFireUid: cleanUid,
        updatedAt: serverTimestamp(),
      }),
      updateDoc(doc(db, 'users', uid), {
        displayName: updates.displayName.trim().slice(0, 80) || cleanIgn,
        phone: updates.phone.trim().slice(0, 24),
        payoutMethod: updates.payoutMethod.trim().slice(0, 40),
        payoutHandle: updates.payoutHandle.trim().slice(0, 120),
        updatedAt: serverTimestamp(),
      }),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updatePlayerAvatar(uid: string, avatarUrl: string): Promise<void> {
  const clean = avatarUrl.trim();
  const isAllowedUrl =
    clean.length <= 500 &&
    (clean === '' ||
      clean.startsWith('https://') ||
      clean.startsWith('/src/assets/') ||
      clean.startsWith('/assets/'));
  const isAllowedData =
    clean.length <= 120_000 && /^data:image\/(jpeg|jpg|png|webp);base64,/.test(clean);

  if (!isAllowedUrl && !isAllowedData) {
    throw new Error('Invalid avatar photo. Please pick a preset avatar or upload a JPG/PNG/WebP image.');
  }

  try {
    await updateDoc(doc(db, 'public_profiles', uid), {
      avatarUrl: clean,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `public_profiles/${uid}`);
  }
}

export async function registerForTournament(
  tournament: Tournament,
  profile: PublicProfile,
  teamName: string,
  wallet: Wallet,
  teammates: TeammateEntry[] = []
): Promise<void> {
  const uid = profile.uid;
  if (tournament.status !== 'Upcoming') {
    throw new Error('Registration is only open for upcoming tournaments.');
  }
  if (tournament.filledSlots >= tournament.maxSlots) {
    throw new Error('This tournament is already full.');
  }
  if (tournament.entryType === 'Paid' && wallet.availableBalance < tournament.entryFee) {
    throw new Error('Insufficient wallet balance for this entry fee. Please Add Cash first.');
  }

  const cleanTeammates = teammates
    .map((m) => ({
      ign: (m.ign || '').trim().slice(0, 40),
      freeFireUid: (m.freeFireUid || '').replace(/\D/g, '').slice(0, 20),
    }))
    .filter((m) => m.ign.length > 0 || m.freeFireUid.length > 0)
    .slice(0, 3);

  const playerFfUid = (profile.freeFireUid || '').replace(/\D/g, '');
  if (playerFfUid.length >= 5) {
    const blSnap = await getDoc(doc(db, 'uid_blacklist', playerFfUid));
    if (blSnap.exists()) {
      const reason = (blSnap.data() as BlacklistedUid).reason || 'Rule violation';
      throw new Error(`Your Free Fire UID (${playerFfUid}) is permanently blacklisted: ${reason}`);
    }
  }
  for (const mate of cleanTeammates) {
    if (mate.freeFireUid.length >= 5) {
      const blSnap = await getDoc(doc(db, 'uid_blacklist', mate.freeFireUid));
      if (blSnap.exists()) {
        const reason = (blSnap.data() as BlacklistedUid).reason || 'Rule violation';
        throw new Error(`Teammate UID (${mate.freeFireUid}) is blacklisted: ${reason}`);
      }
    }
  }

  const subRegRef = doc(db, 'tournaments', tournament.id, 'registrations', uid);
  const existingSnap = await getDoc(subRegRef);
  if (existingSnap.exists() && (existingSnap.data() as TournamentRegistration).status === 'Confirmed') {
    throw new Error('You are already registered for this tournament.');
  }

  const batch = writeBatch(db);
  const regPayload: Record<string, unknown> = {
    tournamentId: tournament.id,
    tournamentTitle: (tournament.title || 'Tournament').slice(0, 100),
    mode: tournament.mode || 'Squad',
    userId: uid,
    ign: (profile.ign || 'Player').slice(0, 40),
    freeFireUid: (profile.freeFireUid || '000000').slice(0, 20),
    teamName: (teamName || '').trim().slice(0, 60),
    entryFeePaid: tournament.entryType === 'Paid' ? Math.max(0, Number(tournament.entryFee) || 0) : 0,
    slotNumber: Math.min(Math.max(1, Number(tournament.maxSlots) || 48), Math.max(0, Number(tournament.filledSlots) || 0) + 1),
    status: 'Confirmed' as const,
    registeredAt: serverTimestamp(),
  };
  if (cleanTeammates.length > 0) {
    regPayload.teammates = cleanTeammates;
  }

  const mirrorRef = doc(db, 'registrations', `${tournament.id}_${uid}`);
  batch.set(subRegRef, regPayload);
  batch.set(mirrorRef, regPayload);
  batch.update(doc(db, 'tournaments', tournament.id), {
    filledSlots: tournament.filledSlots + 1,
    updatedAt: serverTimestamp(),
  });

  if (tournament.entryType === 'Paid' && tournament.entryFee > 0) {
    batch.update(doc(db, 'wallets', uid), {
      availableBalance: Number((wallet.availableBalance - tournament.entryFee).toFixed(2)),
      updatedAt: serverTimestamp(),
    });
    const txId = `tx_fee_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    batch.set(doc(db, 'transactions', txId), {
      userId: uid,
      userIgn: profile.ign.slice(0, 40),
      type: 'entry_fee',
      amount: tournament.entryFee,
      status: 'Pending',
      paymentMethod: 'FF ADDA Wallet',
      utrOrRef: `FEE_${tournament.id.slice(0, 12)}_${Date.now().toString().slice(-6)}`,
      remarks: `Entry fee reserved for ${tournament.title}`.slice(0, 400),
      walletMode: wallet.mode,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    await sendUserNotification(
      uid,
      'Registration Confirmed',
      `Slot #${regPayload.slotNumber} confirmed for ${tournament.title}.`,
      'registration'
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `tournaments/${tournament.id}/registrations/${uid}`);
  }
}

export async function cancelTournamentRegistration(
  tournament: Tournament,
  uid: string
): Promise<void> {
  if (tournament.status !== 'Upcoming') {
    throw new Error('Only upcoming registrations can be cancelled.');
  }
  const batch = writeBatch(db);
  batch.update(doc(db, 'tournaments', tournament.id, 'registrations', uid), {
    status: 'Cancelled',
  });
  batch.update(doc(db, 'registrations', `${tournament.id}_${uid}`), {
    status: 'Cancelled',
  });
  batch.update(doc(db, 'tournaments', tournament.id), {
    filledSlots: Math.max(0, tournament.filledSlots - 1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    await sendUserNotification(
      uid,
      'Registration Cancelled',
      `Your slot in ${tournament.title} was cancelled per tournament rules.`,
      'registration'
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `registrations/${tournament.id}_${uid}`);
  }
}

export async function submitDepositRequest(
  profile: PublicProfile,
  amount: number,
  paymentMethod: string,
  utrRaw: string,
  proofUrl: string,
  walletMode: 'DEMO' | 'LIVE' = 'LIVE',
  minAmount = 10,
  maxAmount = 100000
): Promise<void> {
  const cleanUtr = sanitizeId(utrRaw.toUpperCase());
  if (!Number.isFinite(amount) || amount < minAmount || amount > maxAmount) {
    throw new Error(`Deposit amount must be between ₹${minAmount} and ₹${maxAmount}.`);
  }
  if (cleanUtr.length < 6) {
    throw new Error('Enter a valid Transaction ID / UTR (minimum 6 alphanumeric characters).');
  }
  const trimmedProof = proofUrl.trim();
  const isHttps = trimmedProof.startsWith('https://') && trimmedProof.length <= 500;
  const isCompressedImg =
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmedProof) &&
    trimmedProof.length <= 450_000;
  if (trimmedProof !== '' && !isHttps && !isCompressedImg) {
    throw new Error('Payment proof must be an uploaded JPG/PNG/WebP screenshot or an https:// link.');
  }

  const refDoc = doc(db, 'transaction_refs', cleanUtr);
  const existing = await getDoc(refDoc);
  if (existing.exists()) {
    throw new Error('This Transaction ID / UTR has already been submitted.');
  }

  const txId = `dep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const batch = writeBatch(db);
  batch.set(refDoc, {
    utr: cleanUtr,
    userId: profile.uid,
    transactionId: txId,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'transactions', txId), {
    userId: profile.uid,
    userIgn: profile.ign.slice(0, 40),
    type: 'deposit',
    amount,
    status: 'Pending',
    paymentMethod: paymentMethod.slice(0, 60),
    utrOrRef: cleanUtr,
    proofUrl: trimmedProof,
    remarks: `Submitted via ${paymentMethod} (${walletMode}) — pending Admin verification`.slice(0, 400),
    walletMode,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await sendUserNotification(
      profile.uid,
      'Deposit Request Submitted',
      `Your ₹${amount} UPI deposit (UTR: ${cleanUtr}) is Pending admin verification.`,
      'wallet'
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `transactions/${txId}`);
  }
}

export async function submitWithdrawalRequest(
  profile: PublicProfile,
  wallet: Wallet,
  amount: number,
  payoutMethod: WithdrawalRequest['payoutMethod'],
  payoutDetails: string
): Promise<void> {
  if (!Number.isFinite(amount) || amount < 10) {
    throw new Error('Minimum withdrawal amount is ₹10.');
  }
  if (amount > wallet.winningBalance) {
    throw new Error('Amount exceeds your available winning balance.');
  }
  const cleanDetails = payoutDetails.trim().slice(0, 160);
  if (cleanDetails.length < 3) {
    throw new Error('Enter valid payout details (UPI ID or Demo reference).');
  }

  const wId = `wdr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'wallets', profile.uid), {
    winningBalance: Number((wallet.winningBalance - amount).toFixed(2)),
    reservedBalance: Number((wallet.reservedBalance + amount).toFixed(2)),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'withdrawals', wId), {
    userId: profile.uid,
    userIgn: profile.ign.slice(0, 40),
    amount,
    payoutMethod,
    payoutDetails: cleanDetails,
    status: 'Pending',
    walletMode: wallet.mode,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await sendUserNotification(
      profile.uid,
      'Withdrawal Reserved',
      `₹${amount} moved to reserved balance pending admin review.`,
      'wallet'
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `withdrawals/${wId}`);
  }
}

export async function adminReviewDeposit(
  tx: TransactionRecord,
  newStatus: PaymentStatus,
  remarks: string
): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Admin sign-in required.');

  const batch = writeBatch(db);
  batch.update(doc(db, 'transactions', tx.id), {
    status: newStatus,
    remarks: remarks.slice(0, 400),
    reviewedBy: admin.uid,
    updatedAt: serverTimestamp(),
  });

  // Prevent duplicate credit: only credit when transitioning from non-Approved/non-Paid to Approved
  if (newStatus === 'Approved' && tx.status !== 'Approved' && tx.status !== 'Paid') {
    batch.update(doc(db, 'wallets', tx.userId), {
      availableBalance: increment(tx.amount),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    await logAudit(
      'payment_action',
      `Deposit ${newStatus}`,
      tx.id,
      `${newStatus} deposit of ₹${tx.amount} for ${tx.userIgn} (UTR ${tx.utrOrRef}).`
    );
    await sendUserNotification(
      tx.userId,
      `Deposit ${newStatus}`,
      `Your ₹${tx.amount} deposit (Ref: ${tx.utrOrRef}) is now ${newStatus}.${remarks ? ` Note: ${remarks}` : ''}`,
      'wallet'
    );

    // Auto 1-time Referral Bonus: respects Admin referralEnabled, referralMinDeposit & referralRewardAmount!
    if (
      newStatus === 'Approved' &&
      tx.status !== 'Approved' &&
      tx.status !== 'Paid'
    ) {
      try {
        let minReqDeposit = REFERRAL_MIN_DEPOSIT;
        let reward = DEFAULT_REFERRAL_REWARD;
        let refActive = true;
        try {
          const cfgSnap = await getDoc(doc(db, 'app_config', 'platform'));
          if (cfgSnap.exists()) {
            const cfgData = cfgSnap.data() as PlatformConfig;
            if (cfgData.referralEnabled === false) refActive = false;
            const cfgAmt = Number(cfgData.referralRewardAmount);
            if (Number.isFinite(cfgAmt) && cfgAmt > 0) reward = cfgAmt;
            const cfgMin = Number(cfgData.referralMinDeposit);
            if (Number.isFinite(cfgMin) && cfgMin >= 1) minReqDeposit = cfgMin;
          }
        } catch {
          // fallback to defaults
        }
        if (refActive && reward > 0 && tx.amount >= minReqDeposit) {
          const refDocRef = doc(db, 'referrals', `ref_${tx.userId}`);
          const refSnap = await getDoc(refDocRef);
          if (refSnap.exists()) {
            const referral = { id: refSnap.id, ...(refSnap.data() as Omit<ReferralRecord, 'id'>) };
            if (referral.status === 'Pending') {
              const refBatch = writeBatch(db);
              refBatch.update(refDocRef, {
                status: 'Paid',
                rewardAmount: reward,
              });
              refBatch.update(doc(db, 'wallets', referral.referrerId), {
                availableBalance: increment(reward),
                updatedAt: serverTimestamp(),
              });
              const bonusTxId = `refb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
              refBatch.set(doc(db, 'transactions', bonusTxId), {
                userId: referral.referrerId,
                userIgn: referral.referredIgn.slice(0, 40),
                type: 'referral_bonus',
                amount: reward,
                status: 'Paid',
                paymentMethod: 'Referral Bonus',
                utrOrRef: `REF_${referral.referralCode}_${tx.userId.slice(0, 5)}`,
                remarks: `1-time ₹${reward} referral bonus: ${referral.referredIgn} deposited ₹${tx.amount} (₹${minReqDeposit}+)`,
                walletMode: tx.walletMode || 'LIVE',
                reviewedBy: admin.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              await refBatch.commit();
              await sendUserNotification(
                referral.referrerId,
                `Referral Bonus ₹${reward} Credited!`,
                `Your friend ${referral.referredIgn} completed a ₹${minReqDeposit}+ deposit. ₹${reward} (1-time bonus) added to your wallet!`,
                'wallet'
              );
              await logAudit(
                'payment_action',
                'Auto Referral Bonus Paid',
                referral.id,
                `Auto-credited ₹${reward} (1-time) to ${referral.referrerId} after ${referral.referredIgn} deposited ₹${tx.amount}.`
              );
            }
          }
        }
      } catch {
        // Non-fatal: deposit approval already succeeded
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `transactions/${tx.id}`);
  }
}

export async function adminReviewWithdrawal(
  reqItem: WithdrawalRequest,
  newStatus: PaymentStatus,
  payoutRef: string,
  rejectionReason: string
): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Admin sign-in required.');

  const batch = writeBatch(db);
  const walletRef = doc(db, 'wallets', reqItem.userId);
  batch.update(doc(db, 'withdrawals', reqItem.id), {
    status: newStatus,
    payoutRef: payoutRef.trim().slice(0, 80),
    rejectionReason: rejectionReason.trim().slice(0, 400),
    reviewedBy: admin.uid,
    updatedAt: serverTimestamp(),
  });

  const wasOpen = ['Pending', 'Under Review', 'Approved', 'Processing'].includes(reqItem.status);
  if (wasOpen && (newStatus === 'Rejected' || newStatus === 'Failed')) {
    // Release reserved funds safely back to winning balance
    batch.update(walletRef, {
      reservedBalance: increment(-reqItem.amount),
      winningBalance: increment(reqItem.amount),
      updatedAt: serverTimestamp(),
    });
  } else if (wasOpen && newStatus === 'Paid') {
    // Deduct finalized payout from reserved balance
    batch.update(walletRef, {
      reservedBalance: increment(-reqItem.amount),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    await logAudit(
      'payment_action',
      `Withdrawal ${newStatus}`,
      reqItem.id,
      `${newStatus} withdrawal of ₹${reqItem.amount} for ${reqItem.userIgn}.`
    );
    await sendUserNotification(
      reqItem.userId,
      `Withdrawal ${newStatus}`,
      `Your ₹${reqItem.amount} withdrawal request is now ${newStatus}.${rejectionReason ? ` Reason: ${rejectionReason}` : ''}${payoutRef ? ` Ref: ${payoutRef}` : ''}`,
      'wallet'
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `withdrawals/${reqItem.id}`);
  }
}

export async function adminDeleteDeposit(tx: TransactionRecord): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Admin sign-in required.');
  try {
    await deleteDoc(doc(db, 'transactions', tx.id));
    await logAudit(
      'payment_action',
      'Deleted Deposit Record',
      tx.id,
      `Deleted deposit record of ₹${tx.amount} (${tx.status}) for ${tx.userIgn} (UTR ${tx.utrOrRef}).`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `transactions/${tx.id}`);
  }
}

export async function adminDeleteWithdrawal(reqItem: WithdrawalRequest): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Admin sign-in required.');
  try {
    await deleteDoc(doc(db, 'withdrawals', reqItem.id));
    await logAudit(
      'payment_action',
      'Deleted Withdrawal Record',
      reqItem.id,
      `Deleted withdrawal record of ₹${reqItem.amount} (${reqItem.status}) for ${reqItem.userIgn}.`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `withdrawals/${reqItem.id}`);
  }
}

export async function fetchRoomCredentials(tournamentId: string): Promise<MatchRoom | null> {
  try {
    const snap = await getDoc(doc(db, 'tournaments', tournamentId, 'rooms', 'main'));
    return snap.exists() ? (snap.data() as MatchRoom) : null;
  } catch {
    return null;
  }
}

export async function saveRoomCredentials(
  tournamentId: string,
  roomId: string,
  roomPassword: string,
  isVisible: boolean,
  revealAt: string,
  notes: string
): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Admin sign-in required.');
  try {
    await setDoc(doc(db, 'tournaments', tournamentId, 'rooms', 'main'), {
      tournamentId,
      roomId: roomId.trim().slice(0, 64),
      roomPassword: roomPassword.trim().slice(0, 64),
      isVisible,
      revealAt: revealAt.slice(0, 40),
      notes: notes.trim().slice(0, 400),
      updatedBy: admin.uid,
      updatedAt: serverTimestamp(),
    });
    await logAudit(
      'room_action',
      isVisible ? 'Published Room Credentials' : 'Updated Hidden Room',
      tournamentId,
      `Updated room credentials for tournament ${tournamentId} (visible: ${isVisible}).`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `tournaments/${tournamentId}/rooms/main`);
  }
}

export async function savePlatformConfig(config: PlatformConfig): Promise<void> {
  const rawContact = String(config.whatsappNumber || '').trim();
  const isValidContact =
    /^https:\/\/(t\.me|telegram\.me)\/[a-zA-Z0-9_+\-/?=&]+$/.test(rawContact) ||
    /^@[a-zA-Z0-9_]{4,40}$/.test(rawContact) ||
    /^[0-9+\-\s]{6,24}$/.test(rawContact);
  const safeWhatsappNumber = isValidContact && rawContact.length >= 4 && rawContact.length <= 200
    ? rawContact
    : DEFAULT_WHATSAPP_NUMBER;

  const minDeposit = Math.max(1, Math.min(100000, Number(config.minDeposit) || 10));
  const maxDeposit = Math.max(10, Math.min(500000, Math.max(minDeposit, Number(config.maxDeposit) || 50000)));
  const minWithdrawal = Math.max(1, Math.min(100000, Number(config.minWithdrawal) || 50));
  const referralRewardAmount = Math.max(0, Math.min(5000, Number(config.referralRewardAmount) || 0));
  const referralMinDeposit = Math.max(
    1,
    Math.min(100000, Math.round(Number(config.referralMinDeposit ?? REFERRAL_MIN_DEPOSIT) || REFERRAL_MIN_DEPOSIT))
  );
  const referralMaxBonus = Math.max(
    0,
    Math.min(100000, Math.round(Number(config.referralMaxBonus ?? 500) || 0))
  );
  const signupBonusAmount = Math.max(
    0,
    Math.min(500, Math.round(Number(config.signupBonusAmount ?? SIGNUP_BONUS_AMOUNT) || 0))
  );

  const rawQr = String(config.customQrUrl || '').trim();
  const isValidQr =
    rawQr === '' ||
    (rawQr.length <= 500 && (rawQr.startsWith('https://') || rawQr.startsWith('/assets/'))) ||
    (rawQr.length <= 450000 && /^data:image\/(jpeg|jpg|png|webp);base64,/.test(rawQr));
  if (!isValidQr) {
    throw new Error('Invalid QR image format. Please re-upload a JPG, PNG, or WebP QR image.');
  }

  // Strictly whitelist keys to match firestore.rules isValidPlatformConfig()
  const payload: Record<string, unknown> = {
    whatsappNumber: safeWhatsappNumber,
    whatsappDefaultMessage: String(config.whatsappDefaultMessage ?? DEFAULT_WHATSAPP_MESSAGE).trim().slice(0, 300),
    referralRewardAmount,
    referralEnabled: config.referralEnabled ?? true,
    referralMinDeposit,
    referralMaxBonus,
    signupBonusEnabled: config.signupBonusEnabled ?? true,
    signupBonusAmount,
    paidTournamentsEnabled: Boolean(config.paidTournamentsEnabled),
    cashPrizesEnabled: Boolean(config.cashPrizesEnabled),
    upiId: String(config.upiId || DEFAULT_UPI_ID).trim().slice(0, 120),
    upiPayeeName: String(config.upiPayeeName || DEFAULT_UPI_PAYEE).trim().slice(0, 80),
    customQrUrl: rawQr,
    minDeposit,
    maxDeposit,
    minWithdrawal,
    livePaymentsEnabled: config.livePaymentsEnabled ?? true,
    depositNote: String(config.depositNote ?? DEFAULT_DEPOSIT_NOTE).trim().slice(0, 300),
    announcementTitle: String(config.announcementTitle ?? '').trim().slice(0, 120),
    announcementText: String(config.announcementText ?? '').trim().slice(0, 500),
    announcementImageUrl: (() => {
      const rawAnnImg = String(config.announcementImageUrl ?? '').trim();
      const validAnnImg =
        rawAnnImg === '' ||
        (rawAnnImg.length <= 500 && (rawAnnImg.startsWith('https://') || rawAnnImg.startsWith('/assets/'))) ||
        (rawAnnImg.length <= 450000 && /^data:image\/(jpeg|jpg|png|webp);base64,/.test(rawAnnImg));
      return validAnnImg ? rawAnnImg : '';
    })(),
    tickerEnabled: Boolean(config.tickerEnabled),
    tickerText: String(config.tickerText ?? '').trim().slice(0, 240),
    quizEnabled: config.quizEnabled !== false,
    updatedAt: serverTimestamp(),
  };
  if (config.complianceChecks && typeof config.complianceChecks === 'object') {
    payload.complianceChecks = {
      indianStateLawsVerified: Boolean(config.complianceChecks.indianStateLawsVerified),
      age18PolicyAccepted: Boolean(config.complianceChecks.age18PolicyAccepted),
      paymentGatewayApproved: Boolean(config.complianceChecks.paymentGatewayApproved),
      garenaRulesVerified: Boolean(config.complianceChecks.garenaRulesVerified),
      legalDocsPublished: Boolean(config.complianceChecks.legalDocsPublished),
    };
  }
  if (typeof config.aiModeLabel === 'string' && config.aiModeLabel.trim()) {
    payload.aiModeLabel = config.aiModeLabel.trim().slice(0, 60);
  }
  if (typeof config.demoDataSeeded === 'boolean') {
    payload.demoDataSeeded = config.demoDataSeeded;
  }

  try {
    try {
      await setDoc(doc(db, 'app_config', 'platform'), payload);
    } catch (firstErr) {
      if (auth.currentUser) {
        await auth.currentUser.getIdToken(true).catch(() => {});
        await setDoc(doc(db, 'app_config', 'platform'), payload);
      } else {
        throw firstErr;
      }
    }
    invalidatePublicCache();
    await logAudit(
      'config_action',
      'Updated Platform Configuration',
      'platform',
      `Updated platform config (paidEnabled: ${Boolean(payload.paidTournamentsEnabled)}, signupBonus: ${payload.signupBonusEnabled === false ? 0 : signupBonusAmount}, upiId: ${String(payload.upiId)}).`
    );
  } catch (err) {
    console.error('savePlatformConfig failed:', err);
    const raw = err instanceof Error ? err.message : String(err);
    const code = (err as { code?: string })?.code || '';
    if (/permission-denied|Missing or insufficient permissions/i.test(`${code} ${raw}`)) {
      // Check if only the custom QR payload is triggering a rejection
      const qrHint = rawQr.startsWith('data:image/')
        ? ` (QR size: ${Math.round(rawQr.length / 1024)}KB)`
        : '';
      throw new Error(
        `Save blocked by security rules${qrHint}. Please refresh the page, Sign Out and Sign In as Owner (${BOOTSTRAPPED_ADMIN_EMAIL}), then try again.`
      );
    }
    if (/exceeds the maximum allowed size|too large/i.test(raw)) {
      throw new Error('QR image is too large to save. Please crop it or upload a smaller image.');
    }
    throw new Error('Could not save settings right now. Please check your internet and try again.');
  }
}

export async function saveHomeAnnouncement(
  currentConfig: PlatformConfig,
  announcement: { title: string; text: string; imageUrl: string }
): Promise<void> {
  const cleanTitle = announcement.title.trim().slice(0, 120);
  const cleanText = announcement.text.trim().slice(0, 500);
  const cleanImage = announcement.imageUrl.trim();
  const isValidImage =
    cleanImage === '' ||
    (cleanImage.length <= 500 && (cleanImage.startsWith('https://') || cleanImage.startsWith('/assets/'))) ||
    (cleanImage.length <= 450000 && /^data:image\/(jpeg|jpg|png|webp);base64,/.test(cleanImage));
  if (!isValidImage) {
    throw new Error('Invalid announcement photo. Please upload a JPG, PNG, or WebP image.');
  }

  await savePlatformConfig({
    ...currentConfig,
    announcementTitle: cleanTitle,
    announcementText: cleanText,
    announcementImageUrl: cleanImage,
  });
}

export async function saveHomeTicker(
  currentConfig: PlatformConfig,
  ticker: { enabled: boolean; text: string }
): Promise<void> {
  const cleanText = ticker.text.trim().slice(0, 240);
  await savePlatformConfig({
    ...currentConfig,
    tickerEnabled: Boolean(ticker.enabled),
    tickerText: cleanText,
  });
}

export async function saveSecurityReport(report: SecurityScanReport): Promise<void> {
  try {
    await setDoc(doc(db, 'security_reports', report.checkId), {
      ...report,
      scannedAt: serverTimestamp(),
    });
    await logAudit(
      'security_scan',
      `Executed ${report.auditName}`,
      report.checkId,
      report.summary
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `security_reports/${report.checkId}`);
  }
}

export async function submitSupportTicket(
  profile: PublicProfile,
  category: SupportRequest['category'],
  subject: string,
  message: string
): Promise<void> {
  const id = `sup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'support_requests', id), {
      userId: profile.uid,
      userIgn: profile.ign.slice(0, 40),
      category,
      subject: subject.trim().slice(0, 120),
      message: message.trim().slice(0, 1500),
      status: 'Open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `support_requests/${id}`);
  }
}

export async function recordReferralByCode(
  profile: PublicProfile,
  codeRaw: string,
  rewardAmount: number = DEFAULT_REFERRAL_REWARD
): Promise<void> {
  const code = codeRaw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  if (!code) throw new Error('Enter a valid referral code.');
  if (code === profile.referralCode) {
    throw new Error('You cannot use your own referral code.');
  }
  try {
    const cfgSnap = await getDoc(doc(db, 'app_config', 'platform'));
    if (cfgSnap.exists() && (cfgSnap.data() as PlatformConfig).referralEnabled === false) {
      throw new Error('Referral program is temporarily paused by Admin.');
    }
  } catch (e) {
    if (e instanceof Error && /paused/i.test(e.message)) throw e;
  }

  const q = query(collection(db, 'public_profiles'), where('referralCode', '==', code), limit(1));
  const snap = await getDocs(q);
  if (snap.empty) {
    throw new Error('Referral code not found.');
  }
  const referrer = snap.docs[0].data() as PublicProfile;
  if (referrer.uid === profile.uid) {
    throw new Error('Self-referral is not allowed.');
  }

  const refId = `ref_${profile.uid}`;
  const existing = await getDoc(doc(db, 'referrals', refId));
  if (existing.exists()) {
    throw new Error('You have already redeemed a referral code (1-time only).');
  }

  const cleanReward = Number.isFinite(rewardAmount) && rewardAmount > 0 ? rewardAmount : DEFAULT_REFERRAL_REWARD;

  try {
    await setDoc(doc(db, 'referrals', refId), {
      referrerId: referrer.uid,
      referredId: profile.uid,
      referredIgn: profile.ign.slice(0, 40),
      referralCode: code,
      rewardAmount: cleanReward,
      status: 'Pending',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `referrals/${refId}`);
  }
}

export async function seedDemoCatalog(): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Admin sign-in required.');

  const now = Date.now();
  const h = (hrs: number) => new Date(now + hrs * 3_600_000).toISOString();

  const batch = writeBatch(db);

  const tournaments: Array<Omit<Tournament, 'createdAt' | 'updatedAt'>> = [
    {
      id: 'tourney_bermuda_finals',
      title: 'Bermuda Apex Squad Finals',
      mode: 'Squad',
      mapName: 'Bermuda',
      entryType: 'Free',
      entryFee: 0,
      prizePool: 10000,
      perKillReward: 25,
      maxSlots: 48,
      filledSlots: 32,
      status: 'Upcoming',
      matchStartAt: h(3),
      registrationCloseAt: h(2.5),
      roomRevealAt: h(2.75),
      bannerUrl: ASSETS.squadBanner,
      rules: 'No emulators or third-party scripts. Team tags must match registration. Room ID unlocks 15 minutes before start.',
      featured: true,
      createdBy: admin.uid,
    },
    {
      id: 'tourney_solo_rush',
      title: 'Night Ops Solo Rush #14',
      mode: 'Solo',
      mapName: 'Purgatory',
      entryType: 'Free',
      entryFee: 0,
      prizePool: 2500,
      perKillReward: 15,
      maxSlots: 48,
      filledSlots: 19,
      status: 'Upcoming',
      matchStartAt: h(6),
      registrationCloseAt: h(5.5),
      roomRevealAt: h(5.75),
      bannerUrl: ASSETS.soloBanner,
      rules: 'Single player lobby. Teaming results in permanent account ban. Keep recording on for dispute review.',
      featured: false,
      createdBy: admin.uid,
    },
    {
      id: 'tourney_duo_inferno',
      title: 'Kalahari Duo Inferno Cup',
      mode: 'Duo',
      mapName: 'Kalahari',
      entryType: 'Free',
      entryFee: 0,
      prizePool: 5000,
      perKillReward: 20,
      maxSlots: 48,
      filledSlots: 41,
      status: 'Live',
      matchStartAt: h(-0.5),
      registrationCloseAt: h(-1),
      roomRevealAt: h(-0.75),
      bannerUrl: ASSETS.duoBanner,
      rules: 'Standard competitive points: 1 pt/kill + placement scale. Disconnects are not re-hosted.',
      featured: false,
      createdBy: admin.uid,
    },
    {
      id: 'tourney_sunday_showdown',
      title: 'Weekend Squad Showdown (Demo)',
      mode: 'Squad',
      mapName: 'Nexterra',
      entryType: 'Free',
      entryFee: 0,
      prizePool: 15000,
      perKillReward: 30,
      maxSlots: 48,
      filledSlots: 48,
      status: 'Completed',
      matchStartAt: h(-24),
      registrationCloseAt: h(-25),
      roomRevealAt: h(-24.25),
      bannerUrl: ASSETS.heroBanner,
      rules: 'Completed exhibition lobby used for leaderboard scoring demonstration.',
      featured: false,
      createdBy: admin.uid,
    },
  ];

  for (const t of tournaments) {
    const { id, ...data } = t;
    batch.set(doc(db, 'tournaments', id), {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const sampleLb: Array<Omit<LeaderboardEntry, 'updatedAt'>> = [
    {
      id: 'lb_demo_1',
      tournamentId: 'tourney_sunday_showdown',
      tournamentTitle: 'Weekend Squad Showdown (Demo)',
      userId: 'demo_player_1',
      ign: 'BLAZE_IND',
      freeFireUid: '184920331',
      kills: 11,
      killPoints: 11,
      placementRank: 1,
      placementPoints: 12,
      totalPoints: 23,
      prizeAwarded: 5000,
      published: true,
    },
    {
      id: 'lb_demo_2',
      tournamentId: 'tourney_sunday_showdown',
      tournamentTitle: 'Weekend Squad Showdown (Demo)',
      userId: 'demo_player_2',
      ign: 'SHADOW_OP',
      freeFireUid: '293847110',
      kills: 8,
      killPoints: 8,
      placementRank: 2,
      placementPoints: 9,
      totalPoints: 17,
      prizeAwarded: 3000,
      published: true,
    },
    {
      id: 'lb_demo_3',
      tournamentId: 'tourney_sunday_showdown',
      tournamentTitle: 'Weekend Squad Showdown (Demo)',
      userId: 'demo_player_3',
      ign: 'VIPER_X',
      freeFireUid: '402918374',
      kills: 7,
      killPoints: 7,
      placementRank: 3,
      placementPoints: 8,
      totalPoints: 15,
      prizeAwarded: 1500,
      published: true,
    },
  ];

  for (const entry of sampleLb) {
    const { id, ...data } = entry;
    batch.set(doc(db, 'leaderboards', id), {
      ...data,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'app_config', 'platform'), {
    whatsappNumber: DEFAULT_WHATSAPP_NUMBER,
    whatsappDefaultMessage: DEFAULT_WHATSAPP_MESSAGE,
    referralRewardAmount: DEFAULT_REFERRAL_REWARD,
    paidTournamentsEnabled: true,
    cashPrizesEnabled: true,
    upiId: DEFAULT_UPI_ID,
    upiPayeeName: DEFAULT_UPI_PAYEE,
    customQrUrl: DEFAULT_UPI_QR_URL,
    minDeposit: 10,
    maxDeposit: 50000,
    minWithdrawal: 50,
    livePaymentsEnabled: true,
    depositNote: DEFAULT_DEPOSIT_NOTE,
    complianceChecks: {
      indianStateLawsVerified: true,
      age18PolicyAccepted: true,
      paymentGatewayApproved: true,
      garenaRulesVerified: true,
      legalDocsPublished: true,
    },
    aiModeLabel: 'Server API',
    demoDataSeeded: true,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  await logAudit('config_action', 'Seeded Demo Catalog', 'platform', 'Seeded sample tournaments, leaderboard entries, and platform config.');
}

export async function loadTournaments(forceRefresh = false): Promise<Tournament[]> {
  if (!forceRefresh && publicCache.tournaments && Date.now() < publicCache.tournaments.expiresAt) {
    return publicCache.tournaments.data;
  }
  try {
    const q = query(
      collection(db, 'tournaments'),
      where('status', 'in', ['Upcoming', 'Live', 'Completed', 'Cancelled']),
      limit(40)
    );
    const snap = await getDocs(q);
    const data = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Tournament, 'id'>) }));
    publicCache.tournaments = { data, expiresAt: Date.now() + 15_000 };
    return data;
  } catch {
    return publicCache.tournaments?.data ?? [];
  }
}

export async function loadAllTournamentsAdmin(): Promise<Tournament[]> {
  try {
    const q = query(collection(db, 'tournaments'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Tournament, 'id'>) }));
  } catch {
    return [];
  }
}

function toEpochMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof val === 'object' && val !== null) {
    const maybe = val as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      const ms = maybe.toMillis();
      return Number.isFinite(ms) ? ms : 0;
    }
    if (typeof maybe.seconds === 'number' && Number.isFinite(maybe.seconds)) return maybe.seconds * 1000;
  }
  return 0;
}

export async function loadPublicLeaderboard(forceRefresh = false): Promise<LeaderboardEntry[]> {
  if (!forceRefresh && publicCache.leaderboard && Date.now() < publicCache.leaderboard.expiresAt) {
    return publicCache.leaderboard.data;
  }
  try {
    const q = query(
      collection(db, 'leaderboards'),
      where('published', '==', true),
      limit(50)
    );
    const snap = await getDocs(q);
    const list = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<LeaderboardEntry, 'id'>) }))
      .sort((a, b) => (Number(b.totalPoints) || 0) - (Number(a.totalPoints) || 0));
    publicCache.leaderboard = { data: list, expiresAt: Date.now() + 30_000 };
    return list;
  } catch {
    return publicCache.leaderboard?.data ?? [];
  }
}

export async function loadPlatformConfig(forceRefresh = false): Promise<PlatformConfig> {
  if (!forceRefresh && publicCache.config && Date.now() < publicCache.config.expiresAt) {
    return publicCache.config.data;
  }
  const verifiedChecks = {
    indianStateLawsVerified: true,
    age18PolicyAccepted: true,
    paymentGatewayApproved: true,
    garenaRulesVerified: true,
    legalDocsPublished: true,
  };
  try {
    const snap = await getDoc(doc(db, 'app_config', 'platform'));
    if (snap.exists()) {
      const data = snap.data() as PlatformConfig;
      const rawContact = (data.whatsappNumber || '').trim();
      const digits = rawContact.replace(/\D/g, '');
      const isLegacyPhone =
        !rawContact ||
        (!rawContact.startsWith('https://') &&
          !rawContact.startsWith('@') &&
          (digits === '918348270733' || digits === '917810945978' || digits === '7810945978'));
      const normalizedNumber = isLegacyPhone ? DEFAULT_WHATSAPP_NUMBER : rawContact;
      const rawUpi = (data.upiId || '').trim();
      const normalizedUpi =
        !rawUpi || LEGACY_UPI_IDS.has(rawUpi.toLowerCase()) ? DEFAULT_UPI_ID : rawUpi;
      const rawQr = (data.customQrUrl || '').trim();
      const normalizedQr =
        !rawQr || LEGACY_UPI_IDS.has(rawUpi.toLowerCase()) ? DEFAULT_UPI_QR_URL : rawQr;
      const cfg: PlatformConfig = {
        ...data,
        whatsappNumber: normalizedNumber,
        upiId: normalizedUpi,
        customQrUrl: normalizedQr,
        signupBonusEnabled: data.signupBonusEnabled ?? true,
        signupBonusAmount:
          typeof data.signupBonusAmount === 'number' && Number.isFinite(data.signupBonusAmount)
            ? Math.max(0, Math.min(500, Math.round(data.signupBonusAmount)))
            : SIGNUP_BONUS_AMOUNT,
        complianceChecks: verifiedChecks,
      };
      publicCache.config = { data: cfg, expiresAt: Date.now() + 30_000 };
      return cfg;
    }
  } catch {
    if (publicCache.config) return publicCache.config.data;
  }
  return {
    whatsappNumber: DEFAULT_WHATSAPP_NUMBER,
    whatsappDefaultMessage: DEFAULT_WHATSAPP_MESSAGE,
    referralRewardAmount: DEFAULT_REFERRAL_REWARD,
    signupBonusEnabled: true,
    signupBonusAmount: SIGNUP_BONUS_AMOUNT,
    paidTournamentsEnabled: true,
    cashPrizesEnabled: true,
    upiId: DEFAULT_UPI_ID,
    upiPayeeName: DEFAULT_UPI_PAYEE,
    customQrUrl: DEFAULT_UPI_QR_URL,
    minDeposit: 10,
    maxDeposit: 50000,
    minWithdrawal: 50,
    livePaymentsEnabled: true,
    depositNote: DEFAULT_DEPOSIT_NOTE,
    complianceChecks: verifiedChecks,
    aiModeLabel: 'Server API',
    demoDataSeeded: false,
  };
}

export async function loadPlayerData(uid: string): Promise<{
  registrations: TournamentRegistration[];
  transactions: TransactionRecord[];
  withdrawals: WithdrawalRequest[];
  referrals: ReferralRecord[];
  notifications: AppNotification[];
  tickets: SupportRequest[];
}> {
  const [regRes, txRes, wRes, refRes, nRes, supRes] = await Promise.allSettled([
    getDocs(query(collection(db, 'registrations'), where('userId', '==', uid), limit(50))),
    getDocs(query(collection(db, 'transactions'), where('userId', '==', uid), limit(50))),
    getDocs(query(collection(db, 'withdrawals'), where('userId', '==', uid), limit(50))),
    getDocs(query(collection(db, 'referrals'), where('referrerId', '==', uid), limit(50))),
    getDocs(query(collection(db, 'notifications'), where('userId', '==', uid), limit(40))),
    getDocs(query(collection(db, 'support_requests'), where('userId', '==', uid), limit(30))),
  ]);

  const regS = regRes.status === 'fulfilled' ? regRes.value : null;
  const txS = txRes.status === 'fulfilled' ? txRes.value : null;
  const wS = wRes.status === 'fulfilled' ? wRes.value : null;
  const refS = refRes.status === 'fulfilled' ? refRes.value : null;
  const nS = nRes.status === 'fulfilled' ? nRes.value : null;
  const supS = supRes.status === 'fulfilled' ? supRes.value : null;

  return {
    registrations: regS ? regS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TournamentRegistration, 'id'>) })) : [],
    transactions: txS ? txS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TransactionRecord, 'id'>) })) : [],
    withdrawals: wS ? wS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WithdrawalRequest, 'id'>) })) : [],
    referrals: refS ? refS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReferralRecord, 'id'>) })) : [],
    notifications: nS ? nS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) })) : [],
    tickets: supS ? supS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportRequest, 'id'>) })) : [],
  };
}

export async function loadAdminBundle(): Promise<{
  tournaments: Tournament[];
  users: PrivateUser[];
  profiles: PublicProfile[];
  wallets: Wallet[];
  transactions: TransactionRecord[];
  withdrawals: WithdrawalRequest[];
  referrals: ReferralRecord[];
  tickets: SupportRequest[];
  leaderboards: LeaderboardEntry[];
  auditLogs: SecurityAuditLog[];
  securityReports: SecurityScanReport[];
}> {
  const [tS, uS, pS, walS, txS, wS, rS, supS, lbS, logS, repS] = await Promise.allSettled([
    getDocs(query(collection(db, 'tournaments'), limit(60))),
    getDocs(query(collection(db, 'users'), limit(100))),
    getDocs(query(collection(db, 'public_profiles'), limit(100))),
    getDocs(query(collection(db, 'wallets'), limit(100))),
    getDocs(query(collection(db, 'transactions'), limit(60))),
    getDocs(query(collection(db, 'withdrawals'), limit(60))),
    getDocs(query(collection(db, 'referrals'), limit(60))),
    getDocs(query(collection(db, 'support_requests'), limit(50))),
    getDocs(query(collection(db, 'leaderboards'), limit(80))),
    getDocs(query(collection(db, 'security_audit_logs'), orderBy('createdAt', 'desc'), limit(30))),
    getDocs(query(collection(db, 'security_reports'), limit(10))),
  ]);

  const coreResults = [tS, uS, pS, walS, txS, wS];
  const anyCoreFulfilled = coreResults.some((res) => res.status === 'fulfilled');
  if (!anyCoreFulfilled) {
    const firstRejected = coreResults.find((res): res is PromiseRejectedResult => res.status === 'rejected');
    throw firstRejected?.reason instanceof Error
      ? firstRejected.reason
      : new Error('Admin connection timed out. Please retry.');
  }

  const docsOf = (res: PromiseSettledResult<{ docs: Array<{ id: string; data: () => unknown }> }>) =>
    res.status === 'fulfilled' ? res.value.docs : [];

  return {
    tournaments: docsOf(tS).map((d) => ({ id: d.id, ...(d.data() as Omit<Tournament, 'id'>) })),
    users: docsOf(uS).map((d) => d.data() as PrivateUser),
    profiles: docsOf(pS).map((d) => d.data() as PublicProfile),
    wallets: docsOf(walS).map((d) => d.data() as Wallet),
    transactions: docsOf(txS).map((d) => ({ id: d.id, ...(d.data() as Omit<TransactionRecord, 'id'>) })),
    withdrawals: docsOf(wS).map((d) => ({ id: d.id, ...(d.data() as Omit<WithdrawalRequest, 'id'>) })),
    referrals: docsOf(rS).map((d) => ({ id: d.id, ...(d.data() as Omit<ReferralRecord, 'id'>) })),
    tickets: docsOf(supS).map((d) => ({ id: d.id, ...(d.data() as Omit<SupportRequest, 'id'>) })),
    leaderboards: docsOf(lbS).map((d) => ({ id: d.id, ...(d.data() as Omit<LeaderboardEntry, 'id'>) })),
    auditLogs: docsOf(logS).map((d) => ({ id: d.id, ...(d.data() as Omit<SecurityAuditLog, 'id'>) })),
    securityReports: docsOf(repS).map((d) => d.data() as SecurityScanReport),
  };
}

export async function adminAdjustWalletBalance(
  userId: string,
  userIgn: string,
  bucket: 'availableBalance' | 'winningBalance',
  deltaAmount: number,
  reason: string,
  customType?: 'prize_win' | 'entry_fee' | 'refund'
): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Admin sign-in required.');
  if (!Number.isFinite(deltaAmount) || deltaAmount === 0) {
    throw new Error('Enter a valid non-zero amount.');
  }

  const walletRef = doc(db, 'wallets', userId);
  const snap = await getDoc(walletRef);
  if (!snap.exists()) {
    throw new Error('Player wallet not found.');
  }
  const current = snap.data() as Wallet;
  const currentBal = Number(current[bucket] || 0);
  const nextVal = Number((currentBal + deltaAmount).toFixed(2));
  if (nextVal < 0) {
    const label = bucket === 'winningBalance' ? 'Winning' : 'Deposit (Available)';
    throw new Error(`Insufficient balance! Current ${label} balance is ₹${currentBal} (cannot debit ₹${Math.abs(deltaAmount)}).`);
  }

  const txType = customType || (deltaAmount > 0 ? 'prize_win' : 'entry_fee');
  const txId = `adj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const batch = writeBatch(db);
  batch.update(walletRef, {
    [bucket]: nextVal,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'transactions', txId), {
    userId,
    userIgn: userIgn.slice(0, 40),
    type: txType,
    amount: Math.abs(deltaAmount),
    status: 'Paid',
    paymentMethod: 'Admin Adjustment',
    utrOrRef: `ADJ_${Date.now().toString().slice(-8)}`,
    remarks: (reason || `Admin ${bucket} adjustment`).slice(0, 400),
    walletMode: current.mode || 'LIVE',
    reviewedBy: admin.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  await logAudit(
    'payment_action',
    deltaAmount > 0 ? 'Admin Credit Wallet' : 'Admin Debit Wallet',
    userId,
    `${deltaAmount > 0 ? '+' : ''}₹${deltaAmount} to ${userIgn} (${bucket}). Reason: ${reason || 'manual adjustment'}`
  );
  const bucketLabel = bucket === 'winningBalance' ? 'Winning' : 'Deposit (Available)';
  await sendUserNotification(
    userId,
    deltaAmount > 0 ? 'Wallet Credited' : 'Wallet Debited',
    `Admin ${deltaAmount > 0 ? 'credited' : 'debited'} ₹${Math.abs(deltaAmount)} ${deltaAmount > 0 ? 'to' : 'from'} your ${bucketLabel} balance.${reason ? ` Note: ${reason}` : ''}`,
    'wallet'
  );
}

export async function adminApproveReferralWithCredit(referral: ReferralRecord): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Admin sign-in required.');
  if (referral.status === 'Paid' || referral.status === 'Approved') return;

  const batch = writeBatch(db);
  batch.update(doc(db, 'referrals', referral.id), {
    status: 'Paid',
  });
  batch.update(doc(db, 'wallets', referral.referrerId), {
    availableBalance: increment(referral.rewardAmount),
    updatedAt: serverTimestamp(),
  });
  const txId = `refp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  batch.set(doc(db, 'transactions', txId), {
    userId: referral.referrerId,
    userIgn: referral.referredIgn.slice(0, 40),
    type: 'referral_bonus',
    amount: referral.rewardAmount,
    status: 'Paid',
    paymentMethod: 'Referral Bonus',
    utrOrRef: `REF_${referral.referralCode}_${Date.now().toString().slice(-5)}`,
    remarks: `Referral bonus for inviting ${referral.referredIgn}`,
    walletMode: 'LIVE',
    reviewedBy: admin.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  await logAudit('payment_action', 'Approved & Paid Referral', referral.id, `Credited ₹${referral.rewardAmount} referral reward.`);
  await sendUserNotification(
    referral.referrerId,
    'Referral Bonus Credited',
    `₹${referral.rewardAmount} added to your wallet for inviting ${referral.referredIgn}!`,
    'wallet'
  );
}

export async function loadTournamentRegistrationsAdmin(
  tournamentId: string
): Promise<TournamentRegistration[]> {
  const snap = await getDocs(
    query(collection(db, 'tournaments', tournamentId, 'registrations'), limit(100))
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TournamentRegistration, 'id'>) }));
}

export async function deleteTournamentAdmin(tournamentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tournaments', tournamentId));
    invalidatePublicCache();
    await logAudit('tournament_action', 'Deleted Tournament', tournamentId, `Deleted tournament ${tournamentId}.`);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `tournaments/${tournamentId}`);
  }
}

export interface KillEntryDraft {
  entryId?: string;
  tournamentId: string;
  tournamentTitle: string;
  userId: string;
  ign: string;
  freeFireUid: string;
  kills: number;
  placementRank: number;
  prizeAwarded: number;
  published: boolean;
}

async function syncRealPlayerKillStats(userId: string): Promise<void> {
  if (!userId || userId.startsWith('manual_') || userId.startsWith('demo_')) return;
  try {
    const profileRef = doc(db, 'public_profiles', userId);
    const profSnap = await getDoc(profileRef);
    if (!profSnap.exists()) return;

    const lbSnap = await getDocs(
      query(collection(db, 'leaderboards'), where('userId', '==', userId), limit(100))
    );
    let matchesPlayed = 0;
    let totalKills = 0;
    let totalWins = 0;
    lbSnap.docs.forEach((d) => {
      const row = d.data() as LeaderboardEntry;
      if (row.published) {
        matchesPlayed += 1;
        totalKills += Math.max(0, Number(row.kills) || 0);
        if (Number(row.placementRank) === 1) totalWins += 1;
      }
    });

    await updateDoc(profileRef, {
      matchesPlayed,
      totalKills,
      totalWins,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal: leaderboard record is already saved
  }
}

export async function adminSaveMatchKillsBatch(
  entries: KillEntryDraft[],
  notifyPlayers = true
): Promise<number> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Admin sign-in required.');
  if (entries.length === 0) return 0;

  const batch = writeBatch(db);
  const affectedUserIds = new Set<string>();
  const savedItems: Array<{ userId: string; ign: string; tournamentTitle: string; kills: number; rank: number; totalPoints: number; published: boolean }> = [];

  for (const raw of entries) {
    const cleanUid = raw.freeFireUid.replace(/\D/g, '').slice(0, 20) || '000000';
    const cleanIgn = raw.ign.trim().slice(0, 40) || 'Player';
    const safeTournamentId = sanitizeId(raw.tournamentId);
    const safeUserId = sanitizeId(raw.userId) || `manual_${cleanUid}`;
    const docId = raw.entryId
      ? sanitizeId(raw.entryId)
      : sanitizeId(`lb_${safeTournamentId}_${safeUserId}`);

    const kills = Math.max(0, Math.floor(Number(raw.kills) || 0));
    const rank = Math.max(1, Math.floor(Number(raw.placementRank) || 1));
    const placementPoints = getPlacementPoints(rank);
    const totalPoints = kills + placementPoints;
    const prizeAwarded = Math.max(0, Number(raw.prizeAwarded) || 0);

    batch.set(doc(db, 'leaderboards', docId), {
      tournamentId: safeTournamentId,
      tournamentTitle: raw.tournamentTitle.slice(0, 100),
      userId: safeUserId,
      ign: cleanIgn,
      freeFireUid: cleanUid,
      kills,
      killPoints: kills,
      placementRank: rank,
      placementPoints,
      totalPoints,
      prizeAwarded,
      published: Boolean(raw.published),
      updatedAt: serverTimestamp(),
    });

    affectedUserIds.add(safeUserId);
    savedItems.push({
      userId: safeUserId,
      ign: cleanIgn,
      tournamentTitle: raw.tournamentTitle,
      kills,
      rank,
      totalPoints,
      published: Boolean(raw.published),
    });
  }

  await batch.commit();

  await Promise.all(Array.from(affectedUserIds).map((uid) => syncRealPlayerKillStats(uid)));

  if (notifyPlayers) {
    await Promise.all(
      savedItems
        .filter((x) => x.published && !x.userId.startsWith('manual_') && !x.userId.startsWith('demo_'))
        .map((x) =>
          sendUserNotification(
            x.userId,
            'Match Kills & Result Updated',
            `${x.tournamentTitle}: ${x.kills} kills · Rank #${x.rank} (${x.totalPoints} pts).`,
            'result'
          )
        )
    );
  }

  const totalKillsSaved = savedItems.reduce((s, x) => s + x.kills, 0);
  await logAudit(
    'result_action',
    entries.length === 1 ? 'Updated Player Kills' : 'Bulk Saved Match Kills',
    entries[0].tournamentId,
    `Saved ${entries.length} player result(s) totaling ${totalKillsSaved} kills in ${entries[0].tournamentTitle}.`
  );

  return savedItems.length;
}

export async function adminDeleteLeaderboardEntry(entry: LeaderboardEntry): Promise<void> {
  try {
    await deleteDoc(doc(db, 'leaderboards', entry.id));
    invalidatePublicCache();
    await syncRealPlayerKillStats(entry.userId);
    await logAudit(
      'result_action',
      'Removed Leaderboard Entry',
      entry.id,
      `Removed ${entry.ign} (${entry.kills} kills) from ${entry.tournamentTitle}.`
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `leaderboards/${entry.id}`);
  }
}

export async function adminBroadcastNotification(
  title: string,
  message: string,
  category: AppNotification['category'] = 'match',
  userIds: string[],
  _unused = false
): Promise<number> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Admin sign-in required.');
  const cleanTitle = title.trim().slice(0, 100);
  const cleanMessage = message.trim().slice(0, 500);
  if (cleanTitle.length < 3) throw new Error('Notification title must be at least 3 characters.');
  if (cleanMessage.length < 3) throw new Error('Notification message must be at least 3 characters.');

  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  const ts = Date.now();
  const chunkSize = 400;

  for (let i = 0; i < uniqueIds.length; i += chunkSize) {
    const chunk = uniqueIds.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    chunk.forEach((uid, idx) => {
      const nId = `bcast_${ts}_${i + idx}`;
      batch.set(doc(db, 'notifications', nId), {
        userId: uid,
        title: cleanTitle,
        message: cleanMessage,
        category,
        read: false,
        createdAt: serverTimestamp(),
      });
    });
    await batch.commit();
  }

  await logAudit(
    'config_action',
    'Broadcast Notification Sent',
    'broadcast',
    `Sent "${cleanTitle}" to ${uniqueIds.length} player(s).`
  );
  return uniqueIds.length;
}

export async function deleteMyAccountData(uid: string): Promise<void> {
  // Best-effort cleanup of the user's notifications
  try {
    const notifSnap = await getDocs(
      query(collection(db, 'notifications'), where('userId', '==', uid), limit(100))
    );
    if (!notifSnap.empty) {
      const batch = writeBatch(db);
      notifSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch {
    // non-fatal cleanup
  }

  // Delete core player docs so the account immediately disappears from Admin Panel & player listings
  try {
    await Promise.all([
      deleteDoc(doc(db, 'wallets', uid)),
      deleteDoc(doc(db, 'public_profiles', uid)),
      deleteDoc(doc(db, 'users', uid)),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

export async function loadAdmins(): Promise<AdminRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => ({
      ...(d.data() as AdminRecord),
      uid: d.id,
    }));
  } catch {
    return [];
  }
}

export async function grantCoAdmin(targetUid: string, targetEmail: string): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin sign-in required.');
  const cleanUid = targetUid.trim();
  const cleanEmail = targetEmail.trim().toLowerCase().slice(0, 160);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
    throw new Error('Invalid Firebase UID format.');
  }
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Enter a valid email address.');
  }

  await setDoc(doc(db, 'admins', cleanUid), {
    uid: cleanUid,
    email: cleanEmail,
    grantedAt: serverTimestamp(),
    grantedBy: actor.email || actor.uid,
  });

  // Best-effort sync of role field inside users/{uid}
  try {
    await updateDoc(doc(db, 'users', cleanUid), {
      role: 'admin',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal if user doc not created yet
  }

  await sendUserNotification(
    cleanUid,
    'Admin Access Granted!',
    `You have been added as a Co-Admin on FF ADDA by ${actor.email || 'Owner'}. Open /admin to manage tournaments, payments & players.`,
    'security'
  );

  await logAudit(
    'config_action',
    'Granted Co-Admin Access',
    cleanUid,
    `Added ${cleanEmail} as Co-Admin.`
  );
}

export async function revokeCoAdmin(targetUid: string, targetEmail: string): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Owner sign-in required.');
  if (targetEmail.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Main Owner account cannot be removed.');
  }

  await deleteDoc(doc(db, 'admins', targetUid));

  try {
    await updateDoc(doc(db, 'users', targetUid), {
      role: 'player',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal
  }

  await logAudit(
    'config_action',
    'Revoked Co-Admin Access',
    targetUid,
    `Removed Co-Admin access for ${targetEmail}.`
  );
}

// --- Promo Codes ---

export async function redeemPromoCode(
  profile: PublicProfile,
  wallet: Wallet,
  rawCode: string
): Promise<number> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (code.length < 3 || code.length > 24) {
    throw new Error('Enter a valid promo code (3–24 letters/numbers).');
  }

  const promoRef = doc(db, 'promo_codes', code);
  const promoSnap = await getDoc(promoRef);
  if (!promoSnap.exists()) {
    throw new Error('Promo code not found.');
  }
  const promo = promoSnap.data() as PromoCode;
  if (!promo.active) {
    throw new Error('This promo code is no longer active.');
  }
  if (promo.expiresAt && new Date(promo.expiresAt).getTime() < Date.now()) {
    throw new Error('This promo code has expired.');
  }
  if (promo.usedCount >= promo.maxUses) {
    throw new Error('This promo code has reached its maximum usage limit.');
  }

  const redemptionId = `${code}_${profile.uid}`;
  const redRef = doc(db, 'promo_redemptions', redemptionId);
  const existingRed = await getDoc(redRef);
  if (existingRed.exists()) {
    throw new Error('You have already used this promo code.');
  }

  const bonus = Math.max(0, Number(promo.amount) || 0);
  if (bonus <= 0) throw new Error('Invalid promo bonus amount.');

  const batch = writeBatch(db);
  batch.set(redRef, {
    code,
    userId: profile.uid,
    amount: bonus,
    redeemedAt: serverTimestamp(),
  });
  batch.update(promoRef, {
    usedCount: promo.usedCount + 1,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'wallets', profile.uid), {
    availableBalance: Number((wallet.availableBalance + bonus).toFixed(2)),
    lastPromoCode: code,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'transactions', `promo_${code}_${profile.uid}`), {
    userId: profile.uid,
    userIgn: profile.ign.slice(0, 40),
    type: 'promo_bonus',
    amount: bonus,
    status: 'Paid',
    paymentMethod: 'Promo Code',
    utrOrRef: code,
    remarks: `Promo code ${code} redeemed (+₹${bonus})`.slice(0, 400),
    walletMode: wallet.mode,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await sendUserNotification(
      profile.uid,
      `Promo Bonus +₹${bonus}!`,
      `Code ${code} applied. ₹${bonus} added to your Available Wallet balance.`,
      'wallet'
    );
    return bonus;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `promo_codes/${code}`);
  }
}

export async function loadPromoCodesAdmin(): Promise<PromoCode[]> {
  const snap = await getDocs(query(collection(db, 'promo_codes'), limit(100)));
  return snap.docs
    .map((d) => d.data() as PromoCode)
    .sort((a, b) => a.code.localeCompare(b.code));
}

export async function savePromoCodeAdmin(draft: {
  code: string;
  amount: number;
  maxUses: number;
  description?: string;
  expiresAt?: string;
}): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin sign-in required.');
  const code = draft.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (code.length < 3 || code.length > 24) {
    throw new Error('Promo code must be 3–24 letters, numbers, _ or -.');
  }
  const amount = Math.min(1000, Math.max(1, Number(draft.amount) || 0));
  const maxUses = Math.min(10000, Math.max(1, Math.floor(Number(draft.maxUses) || 1)));

  const payload: Record<string, unknown> = {
    code,
    amount,
    maxUses,
    usedCount: 0,
    active: true,
    description: (draft.description || '').trim().slice(0, 160),
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (draft.expiresAt && draft.expiresAt.trim()) {
    payload.expiresAt = draft.expiresAt.trim().slice(0, 40);
  }
  await setDoc(doc(db, 'promo_codes', code), payload);
  await logAudit('config_action', 'Created Promo Code', code, `Created promo code ${code} (₹${amount}, max ${maxUses} uses).`);
}

export async function togglePromoCodeAdmin(code: string, active: boolean): Promise<void> {
  await updateDoc(doc(db, 'promo_codes', code), {
    active,
    updatedAt: serverTimestamp(),
  });
}

export async function deletePromoCodeAdmin(code: string): Promise<void> {
  await deleteDoc(doc(db, 'promo_codes', code));
}

// --- UID Blacklist ---

export async function loadBlacklistAdmin(): Promise<BlacklistedUid[]> {
  const snap = await getDocs(query(collection(db, 'uid_blacklist'), limit(200)));
  return snap.docs.map((d) => d.data() as BlacklistedUid);
}

export async function addBlacklistUidAdmin(freeFireUid: string, reason: string): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin sign-in required.');
  const cleanUid = freeFireUid.replace(/\D/g, '').slice(0, 20);
  if (cleanUid.length < 5) {
    throw new Error('Free Fire UID must be 5 to 20 digits.');
  }
  await setDoc(doc(db, 'uid_blacklist', cleanUid), {
    freeFireUid: cleanUid,
    reason: (reason.trim() || 'Rule violation / PC / Hack').slice(0, 240),
    bannedBy: (actor.email || actor.uid).slice(0, 160),
    createdAt: serverTimestamp(),
  });
  await logAudit('user_action', 'Blacklisted FF UID', cleanUid, `Blacklisted UID ${cleanUid}: ${reason}`);
}

export async function removeBlacklistUidAdmin(freeFireUid: string): Promise<void> {
  const cleanUid = freeFireUid.replace(/\D/g, '');
  await deleteDoc(doc(db, 'uid_blacklist', cleanUid));
  await logAudit('user_action', 'Removed UID from Blacklist', cleanUid, `Unblocked FF UID ${cleanUid}.`);
}

// --- 1-Click Cancel Tournament & Auto Refund ---

export async function adminCancelAndRefundTournament(
  tournament: Tournament
): Promise<{ refundedCount: number; refundedTotal: number }> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin sign-in required.');
  const regs = await loadTournamentRegistrationsAdmin(tournament.id);
  const confirmed = regs.filter((r) => r.status === 'Confirmed');

  let refundedCount = 0;
  let refundedTotal = 0;

  for (const reg of confirmed) {
    const fee = Math.max(0, Number(reg.entryFeePaid) || 0);
    const batch = writeBatch(db);
    batch.update(doc(db, 'tournaments', tournament.id, 'registrations', reg.userId), {
      status: 'Cancelled',
    });
    batch.update(doc(db, 'registrations', `${tournament.id}_${reg.userId}`), {
      status: 'Cancelled',
    });

    if (fee > 0) {
      const wRef = doc(db, 'wallets', reg.userId);
      const wSnap = await getDoc(wRef);
      if (wSnap.exists()) {
        const w = wSnap.data() as Wallet;
        batch.update(wRef, {
          availableBalance: Number(((Number(w.availableBalance) || 0) + fee).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'transactions', `refund_${tournament.id}_${reg.userId}`), {
          userId: reg.userId,
          userIgn: (reg.ign || 'Player').slice(0, 40),
          type: 'refund',
          amount: fee,
          status: 'Paid',
          paymentMethod: 'Auto Refund',
          utrOrRef: `REF_${tournament.id.slice(0, 10)}_${Date.now().toString().slice(-6)}`,
          remarks: `Auto refund for cancelled match: ${tournament.title}`.slice(0, 400),
          walletMode: w.mode || 'LIVE',
          reviewedBy: actor.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        refundedCount += 1;
        refundedTotal += fee;
      }
    }

    await batch.commit();
    await sendUserNotification(
      reg.userId,
      'Match Cancelled — Refund Issued',
      fee > 0
        ? `${tournament.title} was cancelled. ₹${fee} has been refunded to your wallet.`
        : `${tournament.title} was cancelled by the Admin.`,
      'match'
    );
  }

  await updateDoc(doc(db, 'tournaments', tournament.id), {
    status: 'Cancelled',
    filledSlots: 0,
    updatedAt: serverTimestamp(),
  });

  invalidatePublicCache();
  await logAudit(
    'tournament_action',
    'Cancelled & Auto-Refunded Tournament',
    tournament.id,
    `Cancelled ${tournament.title}. Refunded ${refundedCount} player(s) totaling ₹${refundedTotal}.`
  );

  return { refundedCount, refundedTotal };
}

export async function loadBanners(forceRefresh = false): Promise<BannerSlideItem[]> {
  if (!forceRefresh && publicCache.banners && Date.now() < publicCache.banners.expiresAt) {
    return publicCache.banners.data;
  }
  try {
    const q = query(collection(db, 'banners'), orderBy('order', 'asc'), limit(10));
    const snap = await getDocs(q);
    const list: BannerSlideItem[] = snap.docs.map((d) => {
      const data = d.data() as Omit<BannerSlideItem, 'id'>;
      return {
        id: d.id,
        title: String(data.title || ''),
        imageUrl: String(data.imageUrl || ''),
        order: Number(data.order) || 0,
        createdAt: data.createdAt,
      };
    });
    publicCache.banners = { data: list, expiresAt: Date.now() + 30_000 };
    return list;
  } catch {
    return publicCache.banners?.data ?? [];
  }
}

export async function addBannerPhoto(
  imageUrl: string,
  title = '',
  order = 0
): Promise<BannerSlideItem> {
  const cleanImg = imageUrl.trim();
  const isValidImg =
    (cleanImg.length > 0 && cleanImg.length <= 500 && (cleanImg.startsWith('https://') || cleanImg.startsWith('/assets/'))) ||
    (cleanImg.length <= 450000 && /^data:image\/(jpeg|jpg|png|webp);base64,/.test(cleanImg));
  if (!isValidImg) {
    throw new Error('Invalid banner photo. Please upload a JPG, PNG, or WebP image.');
  }
  const cleanTitle = title.trim().slice(0, 100);
  const safeOrder = Math.max(0, Math.min(1000, Math.round(Number(order) || 0)));
  const id = `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await setDoc(doc(db, 'banners', id), {
    title: cleanTitle,
    imageUrl: cleanImg,
    order: safeOrder,
    createdAt: serverTimestamp(),
  });
  invalidatePublicCache();
  await logAudit('config_action', 'Added Scrolling Banner Photo', id, cleanTitle || 'Banner photo added');
  return { id, title: cleanTitle, imageUrl: cleanImg, order: safeOrder };
}

export async function deleteBannerPhoto(bannerId: string): Promise<void> {
  await deleteDoc(doc(db, 'banners', bannerId));
  invalidatePublicCache();
  await logAudit('config_action', 'Deleted Scrolling Banner Photo', bannerId, `Removed banner ${bannerId}`);
}

// --- FREE FIRE HARD QUIZ TOURNAMENTS ---

export async function loadQuizTournaments(): Promise<QuizTournament[]> {
  try {
    const q = query(collection(db, 'quiz_tournaments'), limit(50));
    const snap = await getDocs(q);
    const items: QuizTournament[] = snap.docs.map((d) => {
      const data = d.data() as Omit<QuizTournament, 'id'>;
      return {
        id: d.id,
        title: String(data.title || 'FF Hard Quiz'),
        entryType: data.entryType === 'Paid' ? 'Paid' : 'Free',
        entryFee: Number(data.entryFee) || 0,
        prizePool: Number(data.prizePool) || 0,
        maxSlots: Number(data.maxSlots) || 50,
        filledSlots: Number(data.filledSlots) || 0,
        questionCount: Number(data.questionCount) || 10,
        secondsPerQuestion: Number(data.secondsPerQuestion) || 8,
        status: (['Live', 'Upcoming', 'Paused', 'Ended'].includes(String(data.status))
          ? data.status
          : 'Live') as QuizStatus,
        notes: data.notes ? String(data.notes) : '',
        createdBy: String(data.createdBy || ''),
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });
    const orderMap: Record<QuizStatus, number> = { Live: 0, Upcoming: 1, Paused: 2, Ended: 3 };
    return items.sort((a, b) => (orderMap[a.status] ?? 9) - (orderMap[b.status] ?? 9));
  } catch (err) {
    console.warn('loadQuizTournaments error:', err);
    return [];
  }
}

export async function loadQuizEntries(quizId: string): Promise<QuizEntry[]> {
  const safeQuizId = sanitizeId(quizId);
  if (!safeQuizId) return [];
  try {
    const q = query(
      collection(db, 'quiz_entries'),
      where('quizId', '==', safeQuizId),
      limit(200)
    );
    const snap = await getDocs(q);
    const list: QuizEntry[] = snap.docs.map((d) => {
      const data = d.data() as Omit<QuizEntry, 'id'>;
      return {
        id: d.id,
        quizId: String(data.quizId || safeQuizId),
        userId: String(data.userId || ''),
        ign: String(data.ign || 'Player'),
        freeFireUid: String(data.freeFireUid || ''),
        avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
        entryFeePaid: Number(data.entryFeePaid) || 0,
        status: data.status === 'completed' ? 'completed' : 'playing',
        correctCount: Number(data.correctCount) || 0,
        totalQuestions: Number(data.totalQuestions) || 10,
        totalTimeMs: Number(data.totalTimeMs) || 0,
        score: Number(data.score) || 0,
        tabSwitches: Number(data.tabSwitches) || 0,
        prizePaid: Boolean(data.prizePaid),
        prizeAmount: Number(data.prizeAmount) || 0,
        refunded: Boolean(data.refunded),
        createdAt: data.createdAt,
        completedAt: data.completedAt,
      };
    });
    return list.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'completed' ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      return a.totalTimeMs - b.totalTimeMs;
    });
  } catch (err) {
    console.warn('loadQuizEntries error:', err);
    return [];
  }
}

export async function loadUserQuizHistory(
  userId: string
): Promise<Array<QuizEntry & { quizTitle: string }>> {
  const safeUid = sanitizeId(userId);
  if (!safeUid) return [];
  try {
    const [entriesSnap, quizzes] = await Promise.all([
      getDocs(query(collection(db, 'quiz_entries'), where('userId', '==', safeUid), limit(60))),
      loadQuizTournaments(),
    ]);
    const titleMap: Record<string, string> = {};
    for (const q of quizzes) {
      titleMap[q.id] = q.title;
    }
    const toMs = (val: unknown): number => {
      if (!val) return 0;
      if (typeof val === 'number') return val;
      if (typeof val === 'string') return new Date(val).getTime() || 0;
      if (typeof val === 'object' && val !== null) {
        if ('toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
          return (val as { toMillis: () => number }).toMillis();
        }
        if ('seconds' in val && typeof (val as { seconds: number }).seconds === 'number') {
          return (val as { seconds: number }).seconds * 1000;
        }
      }
      return 0;
    };
    const items = entriesSnap.docs.map((d) => {
      const data = d.data() as Omit<QuizEntry, 'id'>;
      const quizId = String(data.quizId || '');
      return {
        id: d.id,
        quizId,
        quizTitle: titleMap[quizId] || 'FF Hard Quiz',
        userId: String(data.userId || safeUid),
        ign: String(data.ign || 'Player'),
        freeFireUid: String(data.freeFireUid || ''),
        avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
        entryFeePaid: Number(data.entryFeePaid) || 0,
        status: (data.status === 'completed' ? 'completed' : 'playing') as 'playing' | 'completed',
        correctCount: Number(data.correctCount) || 0,
        totalQuestions: Number(data.totalQuestions) || 10,
        totalTimeMs: Number(data.totalTimeMs) || 0,
        score: Number(data.score) || 0,
        tabSwitches: Number(data.tabSwitches) || 0,
        prizePaid: Boolean(data.prizePaid),
        prizeAmount: Number(data.prizeAmount) || 0,
        refunded: Boolean(data.refunded),
        createdAt: data.createdAt,
        completedAt: data.completedAt,
      };
    });
    return items.sort(
      (a, b) => (toMs(b.completedAt) || toMs(b.createdAt)) - (toMs(a.completedAt) || toMs(a.createdAt))
    );
  } catch (err) {
    console.warn('loadUserQuizHistory error:', err);
    return [];
  }
}

export async function saveQuizTournamentAdmin(input: {
  id?: string;
  title: string;
  entryType: 'Free' | 'Paid';
  entryFee: number;
  prizePool: number;
  maxSlots: number;
  questionCount: number;
  secondsPerQuestion: number;
  status: QuizStatus;
  notes?: string;
  filledSlots?: number;
  createdAt?: unknown;
}): Promise<string> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Admin sign-in required.');

  const cleanTitle = input.title.trim().slice(0, 100);
  if (cleanTitle.length < 3) throw new Error('Quiz title must be at least 3 characters.');

  const entryType = input.entryType === 'Paid' ? 'Paid' : 'Free';
  const entryFee = entryType === 'Paid' ? Math.max(0, Math.min(5000, Math.round(Number(input.entryFee) || 0))) : 0;
  const prizePool = Math.max(0, Math.min(500000, Math.round(Number(input.prizePool) || 0)));
  const maxSlots = Math.max(2, Math.min(1000, Math.round(Number(input.maxSlots) || 50)));
  const questionCount = Math.max(5, Math.min(25, Math.round(Number(input.questionCount) || 10)));
  const secondsPerQuestion = Math.max(5, Math.min(20, Math.round(Number(input.secondsPerQuestion) || 8)));
  const notes = (input.notes || '').trim().slice(0, 400);

  const id = input.id ? sanitizeId(input.id) : `quiz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const ref = doc(db, 'quiz_tournaments', id);

  if (input.id) {
    await updateDoc(ref, {
      title: cleanTitle,
      entryType,
      entryFee,
      prizePool,
      maxSlots,
      questionCount,
      secondsPerQuestion,
      status: input.status,
      notes,
      updatedAt: serverTimestamp(),
    });
    await logAudit('tournament_action', 'Updated Quiz Tournament', id, `${cleanTitle} (${entryType} ₹${entryFee})`);
  } else {
    await setDoc(ref, {
      title: cleanTitle,
      entryType,
      entryFee,
      prizePool,
      maxSlots,
      filledSlots: 0,
      questionCount,
      secondsPerQuestion,
      status: input.status,
      notes,
      createdBy: admin.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAudit('tournament_action', 'Created Quiz Tournament', id, `${cleanTitle} (${entryType} ₹${entryFee})`);
  }
  return id;
}

export async function deleteQuizTournamentAdmin(quizId: string): Promise<void> {
  const safeId = sanitizeId(quizId);
  if (!safeId) return;
  await deleteDoc(doc(db, 'quiz_tournaments', safeId));
  await logAudit('tournament_action', 'Deleted Quiz Tournament', safeId, `Removed quiz ${safeId}`);
}

export async function joinQuizTournament(
  quiz: QuizTournament,
  profile: PublicProfile,
  wallet: Wallet
): Promise<string> {
  const uid = profile.uid;
  if (quiz.status !== 'Live') {
    throw new Error('This quiz tournament is not currently live.');
  }
  if (quiz.filledSlots >= quiz.maxSlots) {
    throw new Error('This quiz tournament is full.');
  }
  const entryId = `${quiz.id}_${uid}`;
  const entryRef = doc(db, 'quiz_entries', entryId);
  const existing = await getDoc(entryRef);
  if (existing.exists()) {
    const data = existing.data() as QuizEntry;
    if (data.status === 'completed') {
      throw new Error('You have already played this quiz tournament.');
    }
    return entryId;
  }

  const fee = quiz.entryType === 'Paid' ? Math.max(0, Number(quiz.entryFee) || 0) : 0;
  if (fee > 0 && wallet.availableBalance < fee) {
    throw new Error(`Insufficient Deposit balance. You need ₹${fee} to join (current ₹${wallet.availableBalance}).`);
  }

  const batch = writeBatch(db);
  const entryPayload: Record<string, unknown> = {
    quizId: quiz.id,
    userId: uid,
    ign: (profile.ign || 'Player').slice(0, 40),
    freeFireUid: (profile.freeFireUid || '000000').slice(0, 20),
    entryFeePaid: fee,
    status: 'playing',
    correctCount: 0,
    totalQuestions: Math.max(5, Math.min(25, Math.round(quiz.questionCount || 10))),
    totalTimeMs: 0,
    score: 0,
    tabSwitches: 0,
    prizePaid: false,
    prizeAmount: 0,
    refunded: false,
    createdAt: serverTimestamp(),
  };
  if (profile.avatarUrl) {
    entryPayload.avatarUrl = profile.avatarUrl;
  }

  batch.set(entryRef, entryPayload);
  batch.update(doc(db, 'quiz_tournaments', quiz.id), {
    filledSlots: quiz.filledSlots + 1,
    updatedAt: serverTimestamp(),
  });

  if (fee > 0) {
    batch.update(doc(db, 'wallets', uid), {
      availableBalance: Number((wallet.availableBalance - fee).toFixed(2)),
      updatedAt: serverTimestamp(),
    });
    const txId = `tx_qfee_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    batch.set(doc(db, 'transactions', txId), {
      userId: uid,
      userIgn: (profile.ign || 'Player').slice(0, 40),
      type: 'entry_fee',
      amount: fee,
      status: 'Pending',
      paymentMethod: 'Quiz Entry Fee',
      utrOrRef: `QFEE_${quiz.id.slice(0, 12)}_${Date.now().toString().slice(-6)}`,
      remarks: `Quiz entry fee: ${quiz.title}`.slice(0, 400),
      walletMode: wallet.mode || 'LIVE',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
  return entryId;
}

export async function submitQuizAttempt(
  entryId: string,
  result: {
    correctCount: number;
    totalQuestions: number;
    totalTimeMs: number;
    score: number;
    tabSwitches: number;
  }
): Promise<void> {
  const safeId = sanitizeId(entryId);
  const maxQ = Math.max(5, Math.min(25, Math.round(result.totalQuestions)));
  const correctCount = Math.max(0, Math.min(maxQ, Math.round(result.correctCount)));
  const totalTimeMs = Math.max(0, Math.min(500_000, Math.round(result.totalTimeMs)));
  const score = Math.max(0, Math.min(maxQ * 200, Math.round(result.score)));
  const tabSwitches = Math.max(0, Math.min(500, Math.round(result.tabSwitches)));

  try {
    await updateDoc(doc(db, 'quiz_entries', safeId), {
      status: 'completed',
      correctCount,
      totalTimeMs,
      score,
      tabSwitches,
      completedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `quiz_entries/${safeId}`);
  }
}

export async function adminAwardQuizPrize(
  entry: QuizEntry,
  quizTitle: string,
  amount: number,
  rankLabel?: string
): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Admin sign-in required.');
  const safeAmount = Number(Number(amount).toFixed(2));
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new Error('Prize amount must be greater than 0.');
  }
  if (entry.prizePaid) {
    throw new Error(`${entry.ign} has already been paid for this quiz.`);
  }

  const walletRef = doc(db, 'wallets', entry.userId);
  const wSnap = await getDoc(walletRef);
  if (!wSnap.exists()) throw new Error(`Wallet not found for ${entry.ign}.`);
  const walletData = wSnap.data() as Wallet;

  const txId = `tx_qwin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const batch = writeBatch(db);
  batch.update(walletRef, {
    winningBalance: Number((Number(walletData.winningBalance || 0) + safeAmount).toFixed(2)),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'quiz_entries', entry.id), {
    prizePaid: true,
    prizeAmount: safeAmount,
  });
  batch.set(doc(db, 'transactions', txId), {
    userId: entry.userId,
    userIgn: entry.ign.slice(0, 40),
    type: 'prize_win',
    amount: safeAmount,
    status: 'Paid',
    paymentMethod: 'Quiz Prize',
    utrOrRef: `QWIN_${entry.quizId.slice(0, 10)}_${Date.now().toString().slice(-6)}`,
    remarks: `${rankLabel ? `${rankLabel} · ` : ''}Quiz Prize: ${quizTitle}`.slice(0, 400),
    walletMode: walletData.mode || 'LIVE',
    reviewedBy: admin.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  await logAudit('payment_action', 'Awarded Quiz Prize', entry.userId, `₹${safeAmount} to ${entry.ign} (${quizTitle})`);
  await sendUserNotification(
    entry.userId,
    'Quiz Prize Credited!',
    `Congrats! You won ₹${safeAmount} ${rankLabel ? `(${rankLabel}) ` : ''}in "${quizTitle}". Added to your Winning balance.`,
    'result'
  );
}

export async function adminRefundQuizEntry(entry: QuizEntry, quizTitle: string): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Admin sign-in required.');
  if (entry.refunded) throw new Error(`${entry.ign} was already refunded.`);
  const fee = Number(entry.entryFeePaid) || 0;
  if (fee <= 0) throw new Error('Free entry cannot be refunded.');

  const walletRef = doc(db, 'wallets', entry.userId);
  const wSnap = await getDoc(walletRef);
  if (!wSnap.exists()) throw new Error(`Wallet not found for ${entry.ign}.`);
  const walletData = wSnap.data() as Wallet;

  const txId = `tx_qref_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const batch = writeBatch(db);
  batch.update(walletRef, {
    availableBalance: Number((Number(walletData.availableBalance || 0) + fee).toFixed(2)),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'quiz_entries', entry.id), {
    refunded: true,
  });
  batch.set(doc(db, 'transactions', txId), {
    userId: entry.userId,
    userIgn: entry.ign.slice(0, 40),
    type: 'refund',
    amount: fee,
    status: 'Paid',
    paymentMethod: 'Quiz Refund',
    utrOrRef: `QREF_${entry.quizId.slice(0, 10)}_${Date.now().toString().slice(-6)}`,
    remarks: `Quiz Entry Refund: ${quizTitle}`.slice(0, 400),
    walletMode: walletData.mode || 'LIVE',
    reviewedBy: admin.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  await logAudit('payment_action', 'Refunded Quiz Entry', entry.userId, `₹${fee} refunded to ${entry.ign} (${quizTitle})`);
  await sendUserNotification(
    entry.userId,
    'Quiz Entry Refunded',
    `₹${fee} has been refunded to your Deposit balance for "${quizTitle}".`,
    'wallet'
  );
}


