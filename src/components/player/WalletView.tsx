import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  QrCode,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  PlatformConfig,
  PublicProfile,
  TransactionRecord,
  Wallet,
  WithdrawalRequest,
} from '../../types';
import {
  buildUpiUri,
  DEFAULT_DEPOSIT_NOTE,
  DEFAULT_UPI_ID,
  DEFAULT_UPI_PAYEE,
  formatCurrency,
  formatDateTime,
} from '../../lib/constants';
import { compressImageToDataUrl } from '../../lib/imageUtils';
import { redeemPromoCode, submitDepositRequest, submitWithdrawalRequest } from '../../lib/firestoreService';
import { useLanguage } from '../../lib/i18n';

interface WalletViewProps {
  signedIn: boolean;
  profile: PublicProfile | null;
  wallet: Wallet | null;
  config: PlatformConfig;
  transactions: TransactionRecord[];
  withdrawals: WithdrawalRequest[];
  onRequireAuth: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  signupBonusAmount?: number;
  accountLoading?: boolean;
  accountError?: string;
  onSignOut?: () => void;
}

const QUICK_AMOUNTS = [50, 100, 200, 500, 1000, 2000];

export const WalletView: React.FC<WalletViewProps> = ({
  signedIn,
  profile,
  wallet,
  config,
  transactions,
  withdrawals,
  onRequireAuth,
  onRefresh,
  onNotify,
  signupBonusAmount = 0,
  accountLoading = false,
  accountError = '',
  onSignOut,
}) => {
  const { t } = useLanguage();
  const isLive = config.livePaymentsEnabled ?? true;
  const upiId = (config.upiId || DEFAULT_UPI_ID).trim();
  const payeeName = (config.upiPayeeName || DEFAULT_UPI_PAYEE).trim();
  const minDeposit = Math.max(1, config.minDeposit ?? 10);
  const maxDeposit = Math.max(minDeposit, config.maxDeposit ?? 50000);
  const minWithdrawal = Math.max(1, config.minWithdrawal ?? 50);
  const depositNote = config.depositNote || DEFAULT_DEPOSIT_NOTE;

  const [tab, setTab] = useState<'overview' | 'deposit' | 'withdraw' | 'history'>('deposit');
  const [depAmount, setDepAmount] = useState('100');
  const [depMethod, setDepMethod] = useState(isLive ? 'UPI QR / App' : 'Demo UPI');
  const [depUtr, setDepUtr] = useState('');
  const [depProof, setDepProof] = useState('');
  const [depProofLink, setDepProofLink] = useState('');
  const [showLinkFallback, setShowLinkFallback] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [previewProof, setPreviewProof] = useState<string | null>(null);

  const [wdAmount, setWdAmount] = useState(String(minWithdrawal));
  const [wdMethod, setWdMethod] = useState<WithdrawalRequest['payoutMethod']>(
    isLive ? 'UPI' : 'Demo Payout'
  );
  const [wdDetails, setWdDetails] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);
  const [busy, setBusy] = useState(false);

  const numericDepAmount = Number(depAmount) || 0;
  const upiUri = buildUpiUri(
    upiId,
    payeeName,
    numericDepAmount > 0 ? numericDepAmount : undefined,
    `FF ADDA ${profile?.ign || 'Deposit'}`
  );

  useEffect(() => {
    if (config.customQrUrl) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(upiUri, {
      width: 320,
      margin: 2,
      color: {
        dark: '#09090B',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [upiUri, config.customQrUrl]);

  const activeQrSrc = config.customQrUrl || qrDataUrl;

  if (!signedIn) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-zinc-800 bg-[#111115] p-6 text-center space-y-2.5">
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-zinc-100">
            {t('wallet_title')}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
            {t('wallet_signed_out_desc')}
          </p>
          {signupBonusAmount > 0 && (
            <p className="text-xs font-semibold text-[#A3FF12]">
              ₹{signupBonusAmount} {t('wallet_bonus_line')}
            </p>
          )}
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-1 h-10 px-6 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-sm cursor-pointer"
          >
            {t('wallet_sign_in_btn')}
          </button>
        </div>
      </div>
    );
  }

  if (!profile || !wallet) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-[#111115] p-8 text-center space-y-3">
        <h1 className="text-2xl font-display font-extrabold text-zinc-100">
          {accountLoading ? t('wallet_loading') : t('wallet_error')}
        </h1>
        <p className="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
          {accountLoading
            ? t('wallet_loading_sub')
            : accountError || t('wallet_error')}
        </p>
        {!accountLoading && (
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="h-10 px-5 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs cursor-pointer"
            >
              {t('retry_sync')}
            </button>
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="h-10 px-5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-red-500/40 text-red-400 font-semibold text-xs cursor-pointer"
              >
                {t('sign_out')}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopiedUpi(true);
      onNotify(`UPI ID copied: ${upiId}`, 'success');
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      onNotify('Could not copy automatically. Please select and copy the UPI ID.', 'info');
    }
  };

  const handleDownloadQr = () => {
    if (!activeQrSrc) return;
    const link = document.createElement('a');
    link.href = activeQrSrc;
    link.download = `ff-adda-upi-${numericDepAmount || 'qr'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setDepProof(compressed);
      setDepProofLink('');
      onNotify('Screenshot attached and compressed successfully.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not process screenshot.', 'error');
    } finally {
      setUploadingProof(false);
      e.target.value = '';
    }
  };

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalProof = depProof || depProofLink.trim();
    setBusy(true);
    try {
      await submitDepositRequest(
        profile,
        Number(depAmount),
        depMethod,
        depUtr,
        finalProof,
        isLive ? 'LIVE' : 'DEMO',
        minDeposit,
        maxDeposit
      );
      setDepUtr('');
      setDepProof('');
      setDepProofLink('');
      await onRefresh();
      onNotify('Deposit request submitted! Admin will verify your UTR and credit your wallet.', 'success');
      setTab('history');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Deposit failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(wdAmount);
    if (!Number.isFinite(amt) || amt < minWithdrawal) {
      onNotify(`Minimum withdrawal amount is ${formatCurrency(minWithdrawal)}.`, 'error');
      return;
    }
    setBusy(true);
    try {
      await submitWithdrawalRequest(profile, wallet, amt, wdMethod, wdDetails);
      setWdDetails('');
      await onRefresh();
      onNotify('Withdrawal requested. Funds reserved safely pending Admin payout.', 'success');
      setTab('history');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Withdrawal failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRedeemPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode.trim()) return;
    setPromoBusy(true);
    try {
      const bonus = await redeemPromoCode(profile, wallet, promoCode);
      setPromoCode('');
      await onRefresh();
      onNotify(`Promo applied! +₹${bonus} added to your wallet.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invalid promo code.', 'error');
    } finally {
      setPromoBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Compact Wallet Header */}
      <section className="rounded-2xl border border-zinc-800 bg-[#111115] p-4 sm:p-5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-wider text-orange-400 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#A3FF12]" />
            {isLive ? 'LIVE UPI MODE · ADMIN VERIFIED' : 'DEMO PAYMENT MODE'}
          </span>
          <span className="text-[11px] font-mono text-zinc-400">
            UID: {profile.freeFireUid}
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-wide text-zinc-100">
          Wallet &amp; UPI Center
        </h1>
        <p className="text-xs text-zinc-400 max-w-xl">
          Instant QR &amp; UPI deposits with UTR + screenshot verification · Fast winning withdrawals to your UPI or Bank.
        </p>
      </section>

      {/* Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-orange-500/10 blur-2xl pointer-events-none" />
          <p className="text-xs text-zinc-500">Available Balance ({isLive ? 'LIVE' : 'DEMO'})</p>
          <p className="text-4xl font-display font-bold text-zinc-100 tabular-nums mt-1">
            {formatCurrency(wallet.availableBalance)}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">Ready for tournament entries</p>
        </div>
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-[#A3FF12]/10 blur-2xl pointer-events-none" />
          <p className="text-xs text-zinc-500">Winning Balance</p>
          <p className="text-4xl font-display font-bold text-[#A3FF12] tabular-nums mt-1">
            {formatCurrency(wallet.winningBalance)}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">Eligible for UPI / Bank withdrawal</p>
        </div>
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5">
          <p className="text-xs text-zinc-500">Reserved for Payout</p>
          <p className="text-4xl font-display font-bold text-orange-400 tabular-nums mt-1">
            {formatCurrency(wallet.reservedBalance)}
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">Released automatically if rejected</p>
        </div>
      </div>

      {/* Compact Promo Code Redeem Strip */}
      <form
        onSubmit={handleRedeemPromo}
        className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-[#111115] px-3 py-2"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300 shrink-0">
          <Tag className="w-3.5 h-3.5 text-[#A3FF12]" />
          Promo Code
        </span>
        <input
          type="text"
          value={promoCode}
          maxLength={24}
          onChange={(e) => setPromoCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
          placeholder="Enter code (e.g. FFADDA10)"
          className="flex-1 min-w-[140px] h-8 px-2.5 rounded-lg bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-xs font-mono uppercase text-zinc-100"
        />
        <button
          type="submit"
          disabled={promoBusy || !promoCode.trim()}
          className="h-8 px-3.5 rounded-lg bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs disabled:opacity-40 cursor-pointer shrink-0"
        >
          {promoBusy ? 'Applying...' : 'Apply'}
        </button>
      </form>

      {/* Action Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#111115] border border-zinc-800 rounded-xl">
        {(
          [
            ['deposit', 'Add Cash (UPI / QR)'],
            ['withdraw', 'Withdraw'],
            ['history', 'History'],
            ['overview', 'Overview'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              tab === k ? 'bg-orange-500 text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => setTab('deposit')}
            className="bg-[#111115] border border-zinc-800 hover:border-orange-500/60 rounded-2xl p-5 text-left space-y-2 transition-colors cursor-pointer"
          >
            <ArrowDownLeft className="w-5 h-5 text-[#A3FF12]" />
            <h2 className="text-xl font-display font-bold text-zinc-100">Scan QR / Pay via UPI</h2>
            <p className="text-xs text-zinc-400">
              Pay directly to <span className="font-mono text-zinc-200">{upiId}</span>, then enter your UTR number and upload the screenshot for verification.
            </p>
          </button>
          <button
            type="button"
            onClick={() => setTab('withdraw')}
            className="bg-[#111115] border border-zinc-800 hover:border-orange-500/60 rounded-2xl p-5 text-left space-y-2 transition-colors cursor-pointer"
          >
            <ArrowUpRight className="w-5 h-5 text-orange-400" />
            <h2 className="text-xl font-display font-bold text-zinc-100">Withdraw Winnings</h2>
            <p className="text-xs text-zinc-400">
              Withdraw directly to your UPI ID or Bank account. Minimum {formatCurrency(minWithdrawal)}.
            </p>
          </button>
        </div>
      )}

      {tab === 'deposit' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Official UPI & QR Scanner Card */}
          <div className="lg:col-span-5 bg-[#111115] border border-orange-500/30 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-orange-400" />
                <h2 className="text-xl font-display font-bold text-zinc-100">Scan & Pay (UPI QR)</h2>
              </div>
              <span className="text-[11px] font-semibold text-[#A3FF12]">
                {isLive ? 'LIVE' : 'DEMO'}
              </span>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">{depositNote}</p>

            {/* Scannable QR Frame */}
            <div className="flex flex-col items-center gap-3 p-4 rounded-2xl bg-[#09090B] border border-zinc-800">
              <div className="w-60 sm:w-64 rounded-2xl bg-white p-2.5 flex items-center justify-center shadow-lg shadow-orange-500/10">
                {activeQrSrc ? (
                  <img
                    src={activeQrSrc}
                    alt={`UPI QR code for ${upiId}`}
                    className="w-full max-h-80 object-contain rounded-xl"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="text-xs text-zinc-500 text-center py-20">Generating QR code...</div>
                )}
              </div>
              <div className="text-center space-y-0.5">
                <p className="text-[11px] text-zinc-500 uppercase tracking-wider">{payeeName}</p>
                <p className="text-sm font-mono font-bold text-[#A3FF12] tabular-nums">
                  {numericDepAmount > 0 ? `Pay ${formatCurrency(numericDepAmount)}` : 'Any Amount'}
                </p>
              </div>
            </div>

            {/* Official UPI ID with Copy */}
            <div className="space-y-1.5">
              <span className="text-[11px] text-zinc-400">Official UPI ID</span>
              <div className="flex items-center gap-2 bg-[#09090B] border border-zinc-800 rounded-xl p-2 pl-3">
                <span className="font-mono text-sm font-semibold text-zinc-100 flex-1 truncate select-all">
                  {upiId}
                </span>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="h-8 px-3 rounded-lg bg-orange-500 hover:bg-orange-400 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {copiedUpi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedUpi ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            {/* Action buttons */}
            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={upiUri}
                className="h-10 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Pay via UPI App
              </a>
              <button
                type="button"
                onClick={handleDownloadQr}
                disabled={!activeQrSrc}
                className="h-10 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-semibold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download QR
              </button>
            </div>
            <p className="text-[11px] text-zinc-500 text-center">
              Supports Google Pay · PhonePe · Paytm · BHIM · Any UPI App
            </p>
          </div>

          {/* Right: Amount + UTR + Screenshot Upload Form */}
          <form
            onSubmit={handleDeposit}
            className="lg:col-span-7 bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-4"
          >
            <div>
              <h2 className="text-2xl font-display font-bold text-zinc-100">
                Submit Payment Proof (UTR & Screenshot)
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                After paying to <span className="font-mono text-orange-400">{upiId}</span>, enter the UTR / Transaction ID and upload your payment screenshot below.
              </p>
            </div>

            {/* Quick Amount Buttons */}
            <div className="space-y-2">
              <span className="text-xs text-zinc-400">Select Amount (INR)</span>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDepAmount(String(amt))}
                    className={`h-9 rounded-xl text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                      Number(depAmount) === amt
                        ? 'bg-orange-500 border-orange-500 text-zinc-950'
                        : 'bg-[#09090B] border-zinc-800 text-zinc-300 hover:border-orange-500/50'
                    }`}
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">
                  Amount (Min ₹{minDeposit} · Max ₹{maxDeposit})
                </span>
                <input
                  type="number"
                  required
                  min={minDeposit}
                  max={maxDeposit}
                  value={depAmount}
                  onChange={(e) => setDepAmount(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm font-mono text-zinc-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Payment App / Method</span>
                <select
                  value={depMethod}
                  onChange={(e) => setDepMethod(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
                >
                  <option value="UPI QR / App">UPI QR / App</option>
                  <option value="Google Pay (GPay)">Google Pay (GPay)</option>
                  <option value="PhonePe">PhonePe</option>
                  <option value="Paytm UPI">Paytm UPI</option>
                  <option value="BHIM / Bank UPI">BHIM / Bank UPI</option>
                  {!isLive && <option value="Demo UPI">Demo UPI</option>}
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs text-zinc-300 font-medium">
                UTR / Transaction ID <span className="text-orange-400">*</span>
              </span>
              <input
                type="text"
                required
                minLength={6}
                maxLength={80}
                value={depUtr}
                onChange={(e) => setDepUtr(e.target.value.toUpperCase())}
                placeholder="Enter 12-digit UTR e.g. 435678901234"
                className="w-full h-11 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm font-mono tracking-wider text-zinc-100"
              />
              <span className="text-[11px] text-zinc-500">
                Duplicate UTR numbers are automatically blocked to prevent double claims.
              </span>
            </label>

            {/* Screenshot / Photo Upload */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-300 font-medium inline-flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-orange-400" />
                  Payment Screenshot Upload (JPG / PNG / WebP)
                </span>
                <button
                  type="button"
                  onClick={() => setShowLinkFallback((v) => !v)}
                  className="text-[11px] text-zinc-400 hover:text-orange-400 cursor-pointer"
                >
                  {showLinkFallback ? 'Hide URL option' : 'Paste link instead'}
                </button>
              </div>

              {depProof ? (
                <div className="relative rounded-2xl overflow-hidden border border-[#A3FF12]/40 bg-[#09090B] p-2.5 flex items-center gap-3">
                  <img
                    src={depProof}
                    alt="Uploaded payment proof preview"
                    className="w-20 h-20 rounded-xl object-cover border border-zinc-800 shrink-0 cursor-pointer"
                    onClick={() => setPreviewProof(depProof)}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-[#A3FF12]">Screenshot attached</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Compressed securely for Admin review. Click thumbnail to zoom.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDepProof('')}
                    className="p-2 rounded-lg text-red-400 hover:bg-red-500/10 cursor-pointer"
                    aria-label="Remove screenshot"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-zinc-700 hover:border-orange-500/60 bg-[#09090B] p-6 text-center transition-colors cursor-pointer">
                  <Upload className="w-6 h-6 text-orange-400" />
                  <span className="text-xs font-medium text-zinc-200">
                    {uploadingProof ? 'Compressing screenshot...' : 'Tap to upload payment screenshot / photo'}
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    JPG, PNG, or WebP · Max 10 MB (auto-compressed)
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingProof}
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              )}

              {showLinkFallback && (
                <input
                  type="url"
                  value={depProofLink}
                  onChange={(e) => {
                    setDepProofLink(e.target.value);
                    if (e.target.value) setDepProof('');
                  }}
                  placeholder="Optional HTTPS receipt link (https://...)"
                  className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-xs text-zinc-100"
                />
              )}
            </div>

            <div className="pt-1">
              <button
                type="submit"
                disabled={busy || uploadingProof}
                className="w-full h-12 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-sm disabled:opacity-60 cursor-pointer transition-colors"
              >
                {busy ? 'Submitting Deposit Request...' : `Submit Deposit (${formatCurrency(numericDepAmount)})`}
              </button>
              <p className="text-[11px] text-zinc-500 mt-2 text-center">
                Deposits are verified manually against the Admin UPI / bank statement before crediting.
              </p>
            </div>
          </form>
        </div>
      )}

      {tab === 'withdraw' && (
        <form onSubmit={handleWithdraw} className="max-w-xl bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-4">
          <h2 className="text-2xl font-display font-bold text-zinc-100">Request Withdrawal</h2>
          <p className="text-xs text-zinc-400">
            Withdrawable winning balance:{' '}
            <span className="font-mono text-[#A3FF12] font-semibold">{formatCurrency(wallet.winningBalance)}</span>{' '}
            · Minimum withdrawal: <span className="font-mono text-zinc-200">{formatCurrency(minWithdrawal)}</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Amount (INR)</span>
              <input
                type="number"
                required
                min={minWithdrawal}
                max={Math.max(minWithdrawal, wallet.winningBalance)}
                value={wdAmount}
                onChange={(e) => setWdAmount(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm font-mono text-zinc-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Payout Method</span>
              <select
                value={wdMethod}
                onChange={(e) => setWdMethod(e.target.value as WithdrawalRequest['payoutMethod'])}
                className="w-full h-11 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
              >
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
                {!isLive && <option value="Demo Payout">Demo Payout</option>}
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">
              {wdMethod === 'Bank Transfer' ? 'Account No, IFSC & Holder Name' : 'Your UPI ID (GPay / PhonePe / Paytm)'}
            </span>
            <input
              type="text"
              required
              value={wdDetails}
              onChange={(e) => setWdDetails(e.target.value)}
              placeholder={wdMethod === 'Bank Transfer' ? 'A/C No, IFSC, Name' : 'e.g. yourname@okaxis'}
              className="w-full h-11 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
            />
          </label>
          <button
            type="submit"
            disabled={busy || wallet.winningBalance < minWithdrawal}
            className="w-full sm:w-auto h-11 px-6 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-sm disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Reserving funds...' : 'Submit Withdrawal Request'}
          </button>
          <p className="text-[11px] text-zinc-500">
            Requested amount is safely moved to Reserved Balance until Admin completes your payout or refunds it if rejected.
          </p>
        </form>
      )}

      {tab === 'history' && (
        <div className="space-y-5">
          <div className="bg-[#111115] border border-zinc-800 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-800">
              <h2 className="text-lg font-display font-bold text-zinc-100">Transactions & Deposits</h2>
            </div>
            {transactions.length === 0 ? (
              <p className="p-6 text-xs text-zinc-500">No transaction records yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-500">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Type</th>
                      <th className="py-2.5 px-4 font-medium">Ref / UTR</th>
                      <th className="py-2.5 px-4 font-medium">Proof</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                      <th className="py-2.5 px-4 font-medium text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70 tabular-nums">
                    {transactions.map((t) => (
                      <tr key={t.id} className="hover:bg-zinc-900/40">
                        <td className="py-2.5 px-4 text-zinc-200 capitalize">{t.type.replace('_', ' ')}</td>
                        <td className="py-2.5 px-4 font-mono text-zinc-400">{t.utrOrRef}</td>
                        <td className="py-2.5 px-4">
                          {t.proofUrl ? (
                            t.proofUrl.startsWith('data:image/') ? (
                              <button
                                type="button"
                                onClick={() => setPreviewProof(t.proofUrl || null)}
                                className="inline-flex items-center gap-1 text-orange-400 hover:underline cursor-pointer"
                              >
                                <img
                                  src={t.proofUrl}
                                  alt="Proof"
                                  className="w-7 h-7 rounded object-cover border border-zinc-700"
                                />
                                View
                              </button>
                            ) : (
                              <a
                                href={t.proofUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-orange-400 hover:underline"
                              >
                                Link
                              </a>
                            )
                          ) : (
                            <span className="text-zinc-600">—</span>
                          )}
                        </td>
                        <td
                          className={`py-2.5 px-4 font-medium ${
                            t.status === 'Approved' || t.status === 'Paid'
                              ? 'text-[#A3FF12]'
                              : t.status === 'Rejected' || t.status === 'Failed'
                                ? 'text-red-400'
                                : 'text-orange-400'
                          }`}
                        >
                          {t.status}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-zinc-100">
                          {formatCurrency(t.amount)}
                        </td>
                        <td className="py-2.5 px-4 text-right text-zinc-500">
                          {formatDateTime(t.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-[#111115] border border-zinc-800 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-800">
              <h2 className="text-lg font-display font-bold text-zinc-100">Withdrawal History</h2>
            </div>
            {withdrawals.length === 0 ? (
              <p className="p-6 text-xs text-zinc-500">No withdrawal requests yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-500">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Method</th>
                      <th className="py-2.5 px-4 font-medium">Payout To</th>
                      <th className="py-2.5 px-4 font-medium">Payout Ref</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                      <th className="py-2.5 px-4 font-medium text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70 tabular-nums">
                    {withdrawals.map((w) => (
                      <tr key={w.id} className="hover:bg-zinc-900/40">
                        <td className="py-2.5 px-4 text-zinc-200">{w.payoutMethod}</td>
                        <td className="py-2.5 px-4 text-zinc-400 truncate max-w-[160px]">{w.payoutDetails}</td>
                        <td className="py-2.5 px-4 font-mono text-zinc-400">{w.payoutRef || '—'}</td>
                        <td
                          className={`py-2.5 px-4 font-medium ${
                            w.status === 'Paid' || w.status === 'Approved'
                              ? 'text-[#A3FF12]'
                              : w.status === 'Rejected' || w.status === 'Failed'
                                ? 'text-red-400'
                                : 'text-orange-400'
                          }`}
                        >
                          {w.status}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-zinc-100">
                          {formatCurrency(w.amount)}
                        </td>
                        <td className="py-2.5 px-4 text-right text-zinc-500">
                          {formatDateTime(w.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Proof Image Lightbox */}
      {previewProof && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewProof(null)}
        >
          <div
            className="max-w-2xl w-full bg-[#111115] border border-zinc-700 rounded-2xl p-3 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={previewProof}
              alt="Payment screenshot proof"
              className="w-full max-h-[75vh] object-contain rounded-xl bg-black"
              referrerPolicy="no-referrer"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="h-9 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
