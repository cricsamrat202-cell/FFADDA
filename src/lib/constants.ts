export const BOOTSTRAPPED_ADMIN_EMAIL = 'cricsamrat202@gmail.com';

export const ASSETS = {
  heroBanner: '/src/assets/images/hero_arena_ultra_1797614997358.jpg',
  heroBannerAlt: '/src/assets/images/hero_ff_tournament_1797613730495.jpg',
  soloBanner: '/src/assets/images/banner_solo_arena_1797613729622.jpg',
  duoBanner: '/src/assets/images/banner_duo_skirmish_1797613729923.jpg',
  squadBanner: '/src/assets/images/banner_squad_championship_1797613732440.jpg',
  trophyBanner: '/src/assets/images/banner_prize_trophy_1797614998242.jpg',
  walletBanner: '/src/assets/images/banner_wallet_upi_1797614996393.jpg',
  defaultAvatar: '/src/assets/images/avatar_pro_player_1797613730977.jpg',
};

export interface AvatarPreset {
  id: string;
  label: string;
  url: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'pro', label: 'Pro Striker', url: '/src/assets/images/avatar_pro_player_1797613730977.jpg' },
  { id: 'ninja', label: 'Neon Ninja', url: '/src/assets/images/avatar_neon_ninja_1798492407075.jpg' },
  { id: 'skull', label: 'Fire Skull', url: '/src/assets/images/avatar_fire_skull_1798492409091.jpg' },
  { id: 'cyber', label: 'Cyber Queen', url: '/src/assets/images/avatar_cyber_queen_1798492409207.jpg' },
  { id: 'wolf', label: 'Golden Wolf', url: '/src/assets/images/avatar_golden_wolf_1798492410041.jpg' },
  { id: 'reaper', label: 'Purple Reaper', url: '/src/assets/images/avatar_purple_reaper_1798492409463.jpg' },
  { id: 'emerald', label: 'Emerald Ghost', url: '/src/assets/images/avatar_emerald_striker_1798492408797.jpg' },
];

export const DEFAULT_UPI_ID = 'cricsamrat202-5@okicici';
export const LEGACY_UPI_IDS = new Set(['cricsamrat202@okaxis']);
export const DEFAULT_UPI_QR_URL = '/assets/upi-qr-ffadda.jpg';
export const DEFAULT_UPI_PAYEE = 'FF ADDA';
export const DEFAULT_DEPOSIT_NOTE =
  'Scan the QR or pay to the UPI ID below, then enter your 12-digit UTR number and upload the payment screenshot.';

export function buildUpiUri(upiId: string, payeeName: string, amount?: number, note?: string): string {
  const pa = (upiId || DEFAULT_UPI_ID).trim();
  const pn = (payeeName || DEFAULT_UPI_PAYEE).trim();
  const params = new URLSearchParams();
  params.set('pa', pa);
  params.set('pn', pn);
  params.set('cu', 'INR');
  if (amount && Number.isFinite(amount) && amount > 0) {
    params.set('am', String(Math.round(amount * 100) / 100));
  }
  params.set('tn', (note || 'FF ADDA Deposit').slice(0, 60));
  return `upi://pay?${params.toString()}`;
}

export const DEFAULT_TELEGRAM_GROUP_URL = 'https://t.me/+wQpxcB9pR0YxOGI1';
export const DEFAULT_TELEGRAM_NUMBER = DEFAULT_TELEGRAM_GROUP_URL;
export const DEFAULT_TELEGRAM_MESSAGE =
  'Hello Admin! I need help regarding the FF ADDA App. Please assist me.';
export const DEFAULT_WHATSAPP_NUMBER = DEFAULT_TELEGRAM_GROUP_URL;
export const DEFAULT_WHATSAPP_MESSAGE = DEFAULT_TELEGRAM_MESSAGE;

export const SIGNUP_BONUS_AMOUNT = 10;
export const DEFAULT_REFERRAL_REWARD = 5;
export const REFERRAL_MIN_DEPOSIT = 20;

export function buildTelegramUrl(contact?: string, message?: string): string {
  const raw = (contact || '').trim();
  if (!raw) return DEFAULT_TELEGRAM_GROUP_URL;

  // Strictly allow only verified Telegram invite / group / channel links
  if (/^https:\/\/(t\.me|telegram\.me)\/[a-zA-Z0-9_+\-\/?=&]+$/.test(raw)) {
    return raw;
  }

  const textQuery = message?.trim() ? `?text=${encodeURIComponent(message.trim())}` : '';
  if (raw.startsWith('@')) {
    const handle = raw.slice(1).replace(/[^a-zA-Z0-9_]/g, '');
    return handle.length >= 4 ? `https://t.me/${handle}${textQuery}` : DEFAULT_TELEGRAM_GROUP_URL;
  }
  if (/^[a-zA-Z][a-zA-Z0-9_]{3,}$/.test(raw)) {
    return `https://t.me/${raw}${textQuery}`;
  }

  // Never expose personal phone numbers — always redirect to the Help Group
  const digits = raw.replace(/\D/g, '');
  if (!digits || digits === '918348270733' || digits === '917810945978' || digits === '7810945978') {
    return DEFAULT_TELEGRAM_GROUP_URL;
  }
  return DEFAULT_TELEGRAM_GROUP_URL;
}

export function buildWhatsAppUrl(number: string, message: string): string {
  return buildTelegramUrl(number, message);
}

export function formatMatchTime(isoDate: string): string {
  if (!isoDate) return 'TBD';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function toLocalDateTimeInput(isoDate?: string): string {
  const date = isoDate ? new Date(isoDate) : new Date(Date.now() + 2 * 3_600_000);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const PLACEMENT_POINTS_TABLE: Record<number, number> = {
  1: 12,
  2: 9,
  3: 8,
  4: 7,
  5: 6,
  6: 5,
  7: 4,
  8: 3,
  9: 2,
  10: 1,
};

export function getPlacementPoints(rank: number): number {
  return PLACEMENT_POINTS_TABLE[rank] ?? 0;
}

export const SECURITY_CHECKS_META = [
  {
    id: 'check_01' as const,
    code: 'CHECK 01',
    name: 'Secret Leak Prevention',
    basis: 'Gitleaks-inspired scan',
    description: 'Scans source code for hardcoded keys, tokens, and passwords with redacted evidence.',
  },
  {
    id: 'check_02' as const,
    code: 'CHECK 02',
    name: 'Personal Data Flow Audit',
    basis: 'Bearer-inspired scan',
    description: 'Tracks PII fields across frontend, backend, and database schemas to limit exposure.',
  },
  {
    id: 'check_03' as const,
    code: 'CHECK 03',
    name: 'Pre-Deploy Production Audit',
    basis: 'ECC Production checklist',
    description: 'Checks auth gates, headers, rate limits, error handling, and legal compliance locks.',
  },
  {
    id: 'check_04' as const,
    code: 'CHECK 04',
    name: 'Deep Security Audit',
    basis: 'Trail of Bits-inspired review',
    description: 'Audits Firestore rules, wallet balance conservation, and registration deduplication.',
  },
  {
    id: 'check_05' as const,
    code: 'CHECK 05',
    name: "Attacker's Perspective Review",
    basis: 'ECC Security Review',
    description: 'Reviews auth bypass risks, CORS, race conditions, and safe staging checks.',
  },
];

export const FAQ_ITEMS = [
  {
    q: 'How do I join a tournament?',
    a: 'Select Solo, Duo, or Squad under Tournaments, confirm your Free Fire UID, and tap Register. Duplicate entries are automatically blocked.',
  },
  {
    q: 'How do Room ID and Password work?',
    a: 'Credentials appear inside My Matches once the organizer publishes them. Only confirmed players can read them.',
  },
  {
    q: 'How do payments and prizes work?',
    a: 'Add balance using the official UPI / QR code and submit your UTR number. After admin verification, balance is credited to your wallet and prizes can be withdrawn to your UPI or bank account.',
  },
  {
    q: 'How are deposits and withdrawals verified?',
    a: 'Deposits require a unique UTR or transaction reference and admin review. Withdrawals reserve winning balance until paid or rejected.',
  },
  {
    q: 'How are leaderboard points scored?',
    a: 'Each elimination gives 1 kill point, added to placement points from 12 (1st) down to 1 (10th).',
  },
  {
    q: 'How do referrals pay out?',
    a: 'Share your referral code. When your friend deposits ₹20 or more (Admin-approved), you receive ₹5 bonus automatically — 1 time per friend.',
  },
];

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatCountdown(isoDate: string, nowMs: number = Date.now()): string {
  const target = new Date(isoDate).getTime();
  if (!Number.isFinite(target)) return 'TBD';
  const diff = target - nowMs;
  if (diff <= 0) return 'Started';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  return `${mins}m ${secs}s`;
}

export function formatDateTime(value: unknown): string {
  if (!value) return '—';
  let date: Date | null = null;
  if (typeof value === 'string' || typeof value === 'number') {
    date = new Date(value);
  } else if (typeof value === 'object' && value !== null) {
    if ('toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
      date = (value as { toDate: () => Date }).toDate();
    } else if ('seconds' in value && typeof (value as { seconds: number }).seconds === 'number') {
      date = new Date((value as { seconds: number }).seconds * 1000);
    }
  }
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
}

export function makeReferralCode(ign: string, uid: string): string {
  const clean = ign.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'FF';
  const suffix = uid.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || '001';
  return `FF${clean}${suffix}`;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escape = (val: string | number) => {
    let str = String(val ?? '');
    // Prevent spreadsheet formula injection
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

