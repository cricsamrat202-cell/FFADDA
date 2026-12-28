export type UserRole = 'player' | 'admin';
export type AccountStatus = 'active' | 'suspended' | 'banned';
export type TournamentMode = 'Solo' | 'Duo' | 'Squad';
export type TournamentMatchType = 'Full Map' | 'Clash Squad';
export type EntryType = 'Free' | 'Paid';
export type TournamentStatus = 'Draft' | 'Upcoming' | 'Live' | 'Completed' | 'Cancelled';
export type PaymentStatus =
  | 'Pending'
  | 'Under Review'
  | 'Approved'
  | 'Processing'
  | 'Paid'
  | 'Rejected'
  | 'Failed';
export type TransactionType =
  | 'deposit'
  | 'withdrawal'
  | 'entry_fee'
  | 'prize_win'
  | 'referral_bonus'
  | 'signup_bonus'
  | 'promo_bonus'
  | 'refund';

export type SecurityCheckStatus =
  | 'Not Scanned'
  | 'Scanning'
  | 'Passed'
  | 'Issues Found'
  | 'Critical Issues'
  | 'Fixed'
  | 'Not Configured';

export type Severity = 'Critical' | 'High' | 'Medium' | 'Low';

export interface PublicProfile {
  uid: string;
  ign: string;
  freeFireUid: string;
  avatarUrl?: string;
  referralCode: string;
  matchesPlayed: number;
  totalKills: number;
  totalWins: number;
  accountStatus: AccountStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateUser {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  role: UserRole;
  referredByCode?: string;
  payoutMethod?: string;
  payoutHandle?: string;
  accountStatus: AccountStatus;
  banReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Tournament {
  id: string;
  title: string;
  mode: TournamentMode;
  matchType?: TournamentMatchType;
  mapName: string;
  entryType: EntryType;
  entryFee: number;
  prizePool: number;
  firstPrize?: number;
  secondPrize?: number;
  thirdPrize?: number;
  perKillReward: number;
  maxSlots: number;
  filledSlots: number;
  status: TournamentStatus;
  matchStartAt: string;
  registrationCloseAt: string;
  roomRevealAt: string;
  bannerUrl: string;
  rules: string;
  featured: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeammateEntry {
  ign: string;
  freeFireUid: string;
}

export interface TournamentRegistration {
  id?: string;
  tournamentId: string;
  tournamentTitle: string;
  mode: TournamentMode;
  userId: string;
  ign: string;
  freeFireUid: string;
  teamName?: string;
  teammates?: TeammateEntry[];
  entryFeePaid: number;
  slotNumber: number;
  status: 'Confirmed' | 'Cancelled';
  registeredAt?: unknown;
}

export interface MatchRoom {
  tournamentId: string;
  roomId: string;
  roomPassword: string;
  isVisible: boolean;
  revealAt: string;
  notes?: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface Wallet {
  userId: string;
  availableBalance: number;
  winningBalance: number;
  reservedBalance: number;
  currency: 'INR';
  mode: 'DEMO' | 'LIVE';
  lastPromoCode?: string;
  updatedAt?: unknown;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  userIgn: string;
  type: TransactionType;
  amount: number;
  status: PaymentStatus;
  paymentMethod: string;
  utrOrRef: string;
  proofUrl?: string;
  remarks?: string;
  walletMode: 'DEMO' | 'LIVE';
  reviewedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WithdrawalRequest {
  id: string;
  userId: string;
  userIgn: string;
  amount: number;
  payoutMethod: 'UPI' | 'Bank Transfer' | 'Demo Payout';
  payoutDetails: string;
  status: PaymentStatus;
  payoutRef?: string;
  rejectionReason?: string;
  reviewedBy?: string;
  walletMode: 'DEMO' | 'LIVE';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaderboardEntry {
  id: string;
  tournamentId: string;
  tournamentTitle: string;
  userId: string;
  ign: string;
  freeFireUid: string;
  kills: number;
  killPoints: number;
  placementRank: number;
  placementPoints: number;
  totalPoints: number;
  prizeAwarded: number;
  published: boolean;
  updatedAt?: unknown;
}

export interface ReferralRecord {
  id: string;
  referrerId: string;
  referredId: string;
  referredIgn: string;
  referralCode: string;
  rewardAmount: number;
  status: 'Pending' | 'Approved' | 'Paid' | 'Rejected';
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: 'registration' | 'room' | 'match' | 'result' | 'wallet' | 'announcement' | 'security';
  read: boolean;
  createdAt?: unknown;
}

export interface SupportRequest {
  id: string;
  userId: string;
  userIgn: string;
  category: 'Tournament' | 'Room Access' | 'Wallet' | 'Account' | 'Bug Report' | 'Other';
  subject: string;
  message: string;
  status: 'Open' | 'In Progress' | 'Resolved' | 'Closed';
  adminReply?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SecurityAuditLog {
  id: string;
  actorId: string;
  actorEmail: string;
  category:
    | 'payment_action'
    | 'user_action'
    | 'tournament_action'
    | 'room_action'
    | 'result_action'
    | 'config_action'
    | 'security_scan';
  action: string;
  targetId: string;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt?: unknown;
}

export interface SecurityFinding {
  id: string;
  title: string;
  severity: Severity;
  component: string;
  evidenceRedacted: string;
  recommendedFix: string;
  remediationStatus: 'Open' | 'Mitigated' | 'Accepted' | 'Info';
}

export interface SecurityScanReport {
  checkId: 'check_01' | 'check_02' | 'check_03' | 'check_04' | 'check_05';
  auditName: string;
  status: SecurityCheckStatus;
  initiatedBy: string;
  scannedAt: string | unknown;
  modulesScanned: number;
  findingsCount: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  summary: string;
  findings: SecurityFinding[];
  externalToolNote?: string;
}

export interface ComplianceChecks {
  indianStateLawsVerified: boolean;
  age18PolicyAccepted: boolean;
  paymentGatewayApproved: boolean;
  garenaRulesVerified: boolean;
  legalDocsPublished: boolean;
}

export interface PlatformConfig {
  whatsappNumber: string;
  whatsappDefaultMessage: string;
  referralRewardAmount: number;
  referralEnabled?: boolean;
  referralMinDeposit?: number;
  referralMaxBonus?: number;
  signupBonusEnabled?: boolean;
  signupBonusAmount?: number;
  paidTournamentsEnabled: boolean;
  cashPrizesEnabled: boolean;
  upiId?: string;
  upiPayeeName?: string;
  customQrUrl?: string;
  minDeposit?: number;
  maxDeposit?: number;
  minWithdrawal?: number;
  livePaymentsEnabled?: boolean;
  depositNote?: string;
  announcementTitle?: string;
  announcementText?: string;
  announcementImageUrl?: string;
  tickerEnabled?: boolean;
  tickerText?: string;
  quizEnabled?: boolean;
  complianceChecks?: ComplianceChecks;
  aiModeLabel?: string;
  demoDataSeeded?: boolean;
  updatedAt?: unknown;
}

export type PlayerTab = 'home' | 'tournaments' | 'matches' | 'wallet' | 'profile';
export type SubView =
  | null
  | 'leaderboard'
  | 'referrals'
  | 'notifications'
  | 'support'
  | 'ai'
  | 'legal'
  | 'admin'
  | 'kills'
  | 'quiz';

export interface AdminRecord {
  uid: string;
  email: string;
  grantedAt?: unknown;
  grantedBy: string;
}

export interface PromoCode {
  code: string;
  amount: number;
  maxUses: number;
  usedCount: number;
  active: boolean;
  expiresAt?: string;
  description?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BlacklistedUid {
  freeFireUid: string;
  reason: string;
  bannedBy: string;
  createdAt?: unknown;
}

export interface BannerSlideItem {
  id: string;
  title: string;
  imageUrl: string;
  order: number;
  createdAt?: unknown;
}

export type QuizStatus = 'Live' | 'Upcoming' | 'Paused' | 'Ended';

export interface QuizTournament {
  id: string;
  title: string;
  entryType: EntryType;
  entryFee: number;
  prizePool: number;
  maxSlots: number;
  filledSlots: number;
  questionCount: number;
  secondsPerQuestion: number;
  status: QuizStatus;
  notes?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuizEntry {
  id: string;
  quizId: string;
  userId: string;
  ign: string;
  freeFireUid: string;
  avatarUrl?: string;
  entryFeePaid: number;
  status: 'playing' | 'completed';
  correctCount: number;
  totalQuestions: number;
  totalTimeMs: number;
  score: number;
  tabSwitches: number;
  prizePaid: boolean;
  prizeAmount: number;
  refunded?: boolean;
  createdAt?: unknown;
  completedAt?: unknown;
}

export type AdminSection =
  | 'overview'
  | 'tournaments'
  | 'quiz'
  | 'rooms'
  | 'payments'
  | 'players'
  | 'results'
  | 'reports'
  | 'promos'
  | 'broadcast'
  | 'support'
  | 'referrals'
  | 'admins'
  | 'ai'
  | 'security'
  | 'settings';
