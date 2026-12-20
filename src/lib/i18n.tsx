import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Globe } from 'lucide-react';

export type AppLang = 'en' | 'hi' | 'bn';

const STORAGE_KEY = 'ff_adda_lang';

const TRANSLATIONS = {
  en: {
    // Nav & Header
    nav_home: 'Home',
    nav_tournaments: 'Tournaments',
    nav_matches: 'My Matches',
    nav_wallet: 'Wallet',
    nav_profile: 'Profile',
    nav_leaderboard: 'Leaderboard',
    admin_panel: 'Admin Panel',
    sign_in: 'Sign In',
    sign_up: 'Sign Up',
    language_label: 'Language',

    // Top banners
    signup_reward_title: 'Sign Up Reward:',
    signup_reward_free: 'FREE',
    signup_reward_sub: 'added directly to Deposit wallet!',
    verify_email_prefix: 'Please verify your email',
    verify_email_suffix: 'via Inbox or Spam folder.',
    resend: 'Resend',
    i_verified: 'I Verified',

    // Home
    hero_badge_fallback: 'Announcement',
    hero_title_fallback: 'Daily Free Fire Tournaments Are Live!',
    hero_desc_fallback: 'Join Solo, Duo & Squad matches with protected room IDs and fast UPI payouts.',
    btn_join_match: 'Join Match',
    btn_browse_matches: 'Browse Matches',
    btn_add_cash: 'Add Cash',
    btn_ai_help: 'AI Help',
    kpi_total_tournaments: 'Total Tournaments',
    kpi_active_regs: 'Active Registrations',
    kpi_total_prize: 'Total Prize Pool',
    kpi_live_now: 'Live Right Now',
    upcoming_live_title: 'Upcoming & Live Matches',
    view_all: 'View All',
    no_tournaments: 'No tournaments published yet',
    season_rewards: 'Season Rewards · Direct UPI Payouts',
    season_rewards_sub: 'Check live standings or manage your UPI wallet anytime.',
    upi_wallet: 'UPI Wallet',
    top_standings: 'Top Standings',
    full_table: 'Full Table',

    // Wallet
    wallet_title: 'UPI Wallet Vault',
    wallet_signed_out_desc: 'Sign in to scan the official UPI QR, deposit with UTR & screenshot proof, and withdraw your winnings.',
    wallet_bonus_line: 'Free Signup Bonus automatically in their Deposit wallet!',
    wallet_sign_in_btn: 'Sign In to Wallet',
    wallet_loading: 'Loading Your Wallet...',
    wallet_loading_sub: 'Please wait a moment while we connect to your FF ADDA wallet.',
    wallet_error: 'Could Not Sync Wallet',
    retry_sync: 'Retry Sync',
    sign_out: 'Sign Out',

    // Profile
    profile_title: 'Player Profile',
    profile_signed_out_desc: 'Sign in to save your Free Fire UID, manage referrals, track winnings, and contact support.',
    profile_sign_in_btn: 'Sign In / Create Account',
    profile_loading: 'Loading Your Profile...',
    profile_loading_sub: 'Please wait a moment while we load your FF ADDA account.',
    profile_error: 'Could Not Sync Profile',
    install_app_title: 'Install FF ADDA App',
    install_app_sub: 'Add to your Android / iPhone home screen',
    edit_ff_id: 'Edit FF ID / Name',
    menu_leaderboard: 'Leaderboard & Results',
    menu_referrals: 'Referrals & Rewards',
    menu_notifications: 'Notifications',
    menu_ai: 'AI Smart Assistant',
    menu_telegram: 'Join Telegram Group',
    menu_telegram_sub: 'Official FF ADDA updates & live support',
    menu_support: 'Help Center & Support',
    menu_legal: 'Legal, Fair Play & Refund Policy',
    open_admin: 'Open Admin Dashboard',
    delete_account: 'Delete Account',
    delete_account_desc: 'Permanently delete your account, profile, FF ID & wallet. This also removes your account from the Admin Panel.',

    // Auth Modal
    auth_sign_in_title: 'Player Sign In',
    auth_sign_up_title: 'Create Account',
    auth_verify_title: 'Verify Your Email',
    auth_reset_title: 'Reset Password',
    auth_continue_google: 'Continue with Google',
    auth_or_email: 'or sign in with email',
    auth_email_label: 'Email Address',
    auth_password_label: 'Password',
    auth_ff_name: 'FF Name (Same as Game) *',
    auth_ff_id: 'FF ID / Game ID (UID) *',
    auth_create_btn: 'Create Account & Verify Email',
    auth_send_reset: 'Send Reset Link',
    auth_need_account: 'Need an account? Sign up',
    auth_forgot: 'Forgot password?',
    auth_back_signin: 'Back to Sign In',
    auth_please_wait: 'Please wait...',
  },
  hi: {
    // Nav & Header
    nav_home: 'होम',
    nav_tournaments: 'टूर्नामेंट',
    nav_matches: 'मेरे मैच',
    nav_wallet: 'वॉलेट',
    nav_profile: 'प्रोफ़ाइल',
    nav_leaderboard: 'लीडरबोर्ड',
    admin_panel: 'एडमिन पैनल',
    sign_in: 'साइन इन',
    sign_up: 'साइन अप',
    language_label: 'भाषा',

    // Top banners
    signup_reward_title: 'साइन अप इनाम:',
    signup_reward_free: 'फ़्री',
    signup_reward_sub: 'सीधे Deposit वॉलेट में जुड़ेगा!',
    verify_email_prefix: 'कृपया अपना ईमेल वेरीफाई करें',
    verify_email_suffix: 'Inbox या Spam फ़ोल्डर से।',
    resend: 'फिर भेजें',
    i_verified: 'वेरीफाई हो गया',

    // Home
    hero_badge_fallback: 'घोषणा',
    hero_title_fallback: 'रोज़ाना Free Fire टूर्नामेंट लाइव हैं!',
    hero_desc_fallback: 'Solo, Duo और Squad मैच खेलें — सुरक्षित रूम ID और तेज़ UPI पेआउट के साथ।',
    btn_join_match: 'मैच जॉइन करें',
    btn_browse_matches: 'मैच देखें',
    btn_add_cash: 'पैसे जोड़ें',
    btn_ai_help: 'AI मदद',
    kpi_total_tournaments: 'कुल टूर्नामेंट',
    kpi_active_regs: 'कुल रजिस्ट्रेशन',
    kpi_total_prize: 'कुल प्राइज़ पूल',
    kpi_live_now: 'अभी लाइव',
    upcoming_live_title: 'आने वाले और लाइव मैच',
    view_all: 'सभी देखें',
    no_tournaments: 'अभी कोई टूर्नामेंट उपलब्ध नहीं है',
    season_rewards: 'सीज़न इनाम · डायरेक्ट UPI पेआउट',
    season_rewards_sub: 'लाइव रैंकिंग देखें या अपना UPI वॉलेट मैनेज करें।',
    upi_wallet: 'UPI वॉलेट',
    top_standings: 'टॉप खिलाड़ी',
    full_table: 'पूरी लिस्ट',

    // Wallet
    wallet_title: 'UPI वॉलेट वॉल्ट',
    wallet_signed_out_desc: 'UPI QR स्कैन करने, UTR व स्क्रीनशॉट से पैसे जोड़ने और जीत की राशि निकालने के लिए साइन इन करें।',
    wallet_bonus_line: 'फ़्री साइन अप बोनस सीधे Deposit वॉलेट में मिलता है!',
    wallet_sign_in_btn: 'वॉलेट के लिए साइन इन करें',
    wallet_loading: 'वॉलेट लोड हो रहा है...',
    wallet_loading_sub: 'कृपया थोड़ा इंतजार करें, आपका FF ADDA वॉलेट कनेक्ट हो रहा है।',
    wallet_error: 'वॉलेट सिंक नहीं हो सका',
    retry_sync: 'दोबारा कोशिश करें',
    sign_out: 'साइन आउट',

    // Profile
    profile_title: 'खिलाड़ी प्रोफ़ाइल',
    profile_signed_out_desc: 'अपना Free Fire UID सेव करने, रेफ़रल कमाने और सपोर्ट पाने के लिए साइन इन करें।',
    profile_sign_in_btn: 'साइन इन / नया अकाउंट',
    profile_loading: 'प्रोफ़ाइल लोड हो रही है...',
    profile_loading_sub: 'कृपया थोड़ा इंतजार करें, आपका अकाउंट लोड हो रहा है।',
    profile_error: 'प्रोफ़ाइल सिंक नहीं हो सकी',
    install_app_title: 'FF ADDA ऐप इंस्टॉल करें',
    install_app_sub: 'Android / iPhone होम स्क्रीन पर जोड़ें',
    edit_ff_id: 'FF ID / नाम बदलें',
    menu_leaderboard: 'लीडरबोर्ड और रिज़ल्ट',
    menu_referrals: 'रेफ़रल और इनाम',
    menu_notifications: 'नोटिफिकेशन',
    menu_ai: 'AI स्मार्ट असिस्टेंट',
    menu_telegram: 'Telegram ग्रुप जॉइन करें',
    menu_telegram_sub: 'ऑफ़िशियल FF ADDA अपडेट्स और सपोर्ट',
    menu_support: 'हेल्प सेंटर और सपोर्ट',
    menu_legal: 'नियम, प्राइवेसी और रिफंड पॉलिसी',
    open_admin: 'एडमिन डैशबोर्ड खोलें',
    delete_account: 'अकाउंट डिलीट करें',
    delete_account_desc: 'अपना अकाउंट, प्रोफ़ाइल, FF ID और वॉलेट हमेशा के लिए डिलीट करें। यह एडमिन पैनल से भी हट जाएगा।',

    // Auth Modal
    auth_sign_in_title: 'प्लेयर साइन इन',
    auth_sign_up_title: 'नया अकाउंट बनाएँ',
    auth_verify_title: 'ईमेल वेरीफाई करें',
    auth_reset_title: 'पासवर्ड रीसेट करें',
    auth_continue_google: 'Google से जारी रखें',
    auth_or_email: 'या ईमेल से साइन इन करें',
    auth_email_label: 'ईमेल पता',
    auth_password_label: 'पासवर्ड',
    auth_ff_name: 'FF नाम (गेम जैसा ही) *',
    auth_ff_id: 'FF ID / गेम ID (UID) *',
    auth_create_btn: 'अकाउंट बनाएँ और ईमेल वेरीफाई करें',
    auth_send_reset: 'रीसेट लिंक भेजें',
    auth_need_account: 'नया अकाउंट चाहिए? साइन अप करें',
    auth_forgot: 'पासवर्ड भूल गए?',
    auth_back_signin: 'साइन इन पर वापस जाएँ',
    auth_please_wait: 'कृपया रुकें...',
  },
  bn: {
    // Nav & Header
    nav_home: 'হোম',
    nav_tournaments: 'টুর্নামেন্ট',
    nav_matches: 'আমার ম্যাচ',
    nav_wallet: 'ওয়ালেট',
    nav_profile: 'প্রোফাইল',
    nav_leaderboard: 'লিডারবোর্ড',
    admin_panel: 'অ্যাডমিন প্যানেল',
    sign_in: 'সাইন ইন',
    sign_up: 'সাইন আপ',
    language_label: 'ভাষা',

    // Top banners
    signup_reward_title: 'সাইন আপ রিওয়ার্ড:',
    signup_reward_free: 'ফ্রি',
    signup_reward_sub: 'সরাসরি Deposit ওয়ালেটে যোগ হবে!',
    verify_email_prefix: 'অনুগ্রহ করে ইমেইল ভেরিফাই করুন',
    verify_email_suffix: 'Inbox বা Spam ফোল্ডার থেকে।',
    resend: 'আবার পাঠান',
    i_verified: 'ভেরিফাই করেছি',

    // Home
    hero_badge_fallback: 'অ্যানাউন্সমেন্ট',
    hero_title_fallback: 'প্রতিদিন Free Fire টুর্নামেন্ট চলছে!',
    hero_desc_fallback: 'Solo, Duo ও Squad ম্যাচ খেলুন — সুরক্ষিত রুম ID ও দ্রুত UPI পেআউট সহ।',
    btn_join_match: 'ম্যাচ জয়েন করুন',
    btn_browse_matches: 'ম্যাচ দেখুন',
    btn_add_cash: 'টাকা অ্যাড করুন',
    btn_ai_help: 'AI সাহায্য',
    kpi_total_tournaments: 'মোট টুর্নামেন্ট',
    kpi_active_regs: 'মোট রেজিস্ট্রেশন',
    kpi_total_prize: 'মোট প্রাইজ পুল',
    kpi_live_now: 'এখন লাইভ',
    upcoming_live_title: 'আসন্ন ও লাইভ ম্যাচ',
    view_all: 'সব দেখুন',
    no_tournaments: 'এখনো কোনো টুর্নামেন্ট প্রকাশ হয়নি',
    season_rewards: 'সিজন রিওয়ার্ড · সরাসরি UPI পেআউট',
    season_rewards_sub: 'লাইভ স্ট্যান্ডিং দেখুন বা UPI ওয়ালেট পরিচালনা করুন।',
    upi_wallet: 'UPI ওয়ালেট',
    top_standings: 'সেরা প্লেয়ার',
    full_table: 'পুরো তালিকা',

    // Wallet
    wallet_title: 'UPI ওয়ালেট ভল্ট',
    wallet_signed_out_desc: 'UPI QR স্ক্যান, UTR ও স্ক্রিনশট দিয়ে ডিপোজিট এবং উইনিং টাকা তুলতে সাইন ইন করুন।',
    wallet_bonus_line: 'ফ্রি সাইন আপ বোনাস সরাসরি Deposit ওয়ালেটে যোগ হয়!',
    wallet_sign_in_btn: 'ওয়ালেটের জন্য সাইন ইন করুন',
    wallet_loading: 'ওয়ালেট লোড হচ্ছে...',
    wallet_loading_sub: 'একটু অপেক্ষা করুন, আপনার FF ADDA ওয়ালেট কানেক্ট হচ্ছে।',
    wallet_error: 'ওয়ালেট সিঙ্ক হয়নি',
    retry_sync: 'আবার চেষ্টা করুন',
    sign_out: 'সাইন আউট',

    // Profile
    profile_title: 'প্লেয়ার প্রোফাইল',
    profile_signed_out_desc: 'Free Fire UID সেভ করতে, রেফারেল থেকে আয় করতে ও সাপোর্ট পেতে সাইন ইন করুন।',
    profile_sign_in_btn: 'সাইন ইন / নতুন অ্যাকাউন্ট',
    profile_loading: 'প্রোফাইল লোড হচ্ছে...',
    profile_loading_sub: 'একটু অপেক্ষা করুন, আপনার অ্যাকাউন্ট লোড হচ্ছে।',
    profile_error: 'প্রোফাইল সিঙ্ক হয়নি',
    install_app_title: 'FF ADDA অ্যাপ ইনস্টল করুন',
    install_app_sub: 'Android / iPhone হোম স্ক্রিনে যোগ করুন',
    edit_ff_id: 'FF ID / নাম বদলান',
    menu_leaderboard: 'লিডারবোর্ড ও রেজাল্ট',
    menu_referrals: 'রেফারেল ও রিওয়ার্ড',
    menu_notifications: 'নোটিফিকেশন',
    menu_ai: 'AI স্মার্ট অ্যাসিস্ট্যান্ট',
    menu_telegram: 'Join Telegram Group',
    menu_telegram_sub: 'অফিশিয়াল FF ADDA আপডেট ও লাইভ সাপোর্ট',
    menu_support: 'হেল্প সেন্টার ও সাপোর্ট',
    menu_legal: 'নিয়ম, প্রাইভেসি ও রিফান্ড পলিসি',
    open_admin: 'অ্যাডমিন ড্যাশবোর্ড খুলুন',
    delete_account: 'অ্যাকাউন্ট ডিলিট করুন',
    delete_account_desc: 'আপনার অ্যাকাউন্ট, প্রোফাইল, FF ID ও ওয়ালেট চিরতরে ডিলিট করুন। এটি অ্যাডমিন প্যানেল থেকেও সরে যাবে।',

    // Auth Modal
    auth_sign_in_title: 'প্লেয়ার সাইন ইন',
    auth_sign_up_title: 'নতুন অ্যাকাউন্ট খুলুন',
    auth_verify_title: 'ইমেইল ভেরিফাই করুন',
    auth_reset_title: 'পাসওয়ার্ড রিসেট করুন',
    auth_continue_google: 'Google দিয়ে চালিয়ে যান',
    auth_or_email: 'অথবা ইমেইল দিয়ে সাইন ইন করুন',
    auth_email_label: 'ইমেইল ঠিকানা',
    auth_password_label: 'পাসওয়ার্ড',
    auth_ff_name: 'FF নাম (গেমের মতোই) *',
    auth_ff_id: 'FF ID / গেম ID (UID) *',
    auth_create_btn: 'অ্যাকাউন্ট খুলুন ও ইমেইল ভেরিফাই করুন',
    auth_send_reset: 'রিসেট লিংক পাঠান',
    auth_need_account: 'নতুন অ্যাকাউন্ট লাগবে? সাইন আপ করুন',
    auth_forgot: 'পাসওয়ার্ড ভুলে গেছেন?',
    auth_back_signin: 'সাইন ইন-এ ফিরে যান',
    auth_please_wait: 'অপেক্ষা করুন...',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.en;

interface LanguageContextValue {
  lang: AppLang;
  setLang: (lang: AppLang) => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  t: (key) => TRANSLATIONS.en[key],
});

function readStoredLang(): AppLang {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === 'en' || val === 'hi' || val === 'bn') return val;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLang>(readStoredLang);

  const setLang = (next: AppLang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      setLang,
      t: (key: TranslationKey) => TRANSLATIONS[lang][key] || TRANSLATIONS.en[key],
    }),
    [lang]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

const LANG_OPTIONS: Array<{ id: AppLang; short: string; label: string }> = [
  { id: 'en', short: 'EN', label: 'English' },
  { id: 'hi', short: 'हिं', label: 'हिंदी' },
  { id: 'bn', short: 'বাং', label: 'বাংলা' },
];

export const LanguageSelector: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { lang, setLang, t } = useLanguage();

  if (compact) {
    return (
      <label className="relative inline-flex items-center shrink-0">
        <Globe className="w-3.5 h-3.5 text-zinc-400 pointer-events-none absolute left-2" />
        <select
          aria-label={t('language_label')}
          value={lang}
          onChange={(e) => setLang(e.target.value as AppLang)}
          className="h-9 pl-7 pr-1.5 sm:pr-2 max-w-[78px] sm:max-w-none rounded-xl bg-[#111115] border border-zinc-800 hover:border-orange-500/50 text-[11px] font-semibold text-zinc-100 focus:outline-none focus:border-orange-500 cursor-pointer"
        >
          {LANG_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id} className="bg-[#111115] text-zinc-100">
              {opt.short} · {opt.label}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <Globe className="w-4 h-4 text-orange-400 shrink-0" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-zinc-100">{t('language_label')}</p>
          <p className="text-xs text-zinc-400">English · हिंदी · বাংলা</p>
        </div>
      </div>
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#09090B] border border-zinc-800">
        {LANG_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setLang(opt.id)}
            className={`h-8 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              lang === opt.id
                ? 'bg-orange-500 text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
};
