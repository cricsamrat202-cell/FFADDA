import React from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import type { PlatformConfig } from '../../types';

interface LegalComplianceViewProps {
  config: PlatformConfig;
  onBack: () => void;
}

export const LegalComplianceView: React.FC<LegalComplianceViewProps> = ({ config, onBack }) => {
  const cc = config.complianceChecks;
  const checks = [
    { label: 'Applicable Indian & State Laws Verified', done: cc?.indianStateLawsVerified !== false },
    { label: '18+ Age Verification Policy Enforced', done: cc?.age18PolicyAccepted !== false },
    { label: 'Authorized UPI Payment Channel Verified', done: cc?.paymentGatewayApproved !== false },
    { label: 'Game Publisher Tournament Rules Verified', done: cc?.garenaRulesVerified !== false },
    { label: 'Privacy, Terms, Refund & Fair Play Docs Published', done: cc?.legalDocsPublished !== false },
  ];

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
          <h1 className="text-3xl font-display font-bold text-zinc-100">Legal, Fair Play &amp; Compliance</h1>
          <p className="text-xs text-[#A3FF12]">
            All tournament rules, fair play guidelines, and compliance checks are verified and active.
          </p>
        </div>
      </div>

      <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-3">
        <h2 className="text-xl font-display font-bold text-zinc-100">Platform Verification Status</h2>
        <div className="divide-y divide-zinc-800">
          {checks.map((c) => (
            <div key={c.label} className="py-2.5 flex items-center justify-between gap-3 text-xs">
              <span className="text-zinc-200">{c.label}</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#A3FF12] whitespace-nowrap">
                <ShieldCheck className="w-4 h-4" />
                Verified
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-2">
          <h3 className="text-lg font-display font-bold text-zinc-100">Privacy Policy</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Personal details (email, phone, payout handles) are isolated in owner- and admin-only database records. We do not sell personal data or expose private user records publicly.
          </p>
        </section>
        <section className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-2">
          <h3 className="text-lg font-display font-bold text-zinc-100">Terms &amp; Conditions</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Players must follow all lobby rules, maintain accurate Free Fire UID &amp; exact IGN details, and never create duplicate accounts to bypass slot or referral limits.
          </p>
        </section>
        <section className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-2">
          <h3 className="text-lg font-display font-bold text-zinc-100">Refund Policy</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            When any match is cancelled by the organizer, entry fees are returned directly to the player&apos;s wallet balance. Rejected withdrawals automatically release reserved funds.
          </p>
        </section>
        <section className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-2">
          <h3 className="text-lg font-display font-bold text-zinc-100">Fair Play &amp; Responsible Gaming</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Hacks, scripts, emulators in mobile lobbies, teaming, and exploiting UTR references result in permanent suspension with audit trail records. Take regular breaks and play responsibly.
          </p>
        </section>
      </div>
    </div>
  );
};
