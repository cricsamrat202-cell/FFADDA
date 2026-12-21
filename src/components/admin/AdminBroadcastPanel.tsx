import React, { useEffect, useState } from 'react';
import { BellRing, Send, Info, Megaphone, Upload, Trash2, Radio, Save, ImagePlus, Plus } from 'lucide-react';
import type { AppNotification, BannerSlideItem, PlatformConfig, PrivateUser } from '../../types';
import { ASSETS } from '../../lib/constants';
import { compressBannerToDataUrl } from '../../lib/imageUtils';
import {
  addBannerPhoto,
  adminBroadcastNotification,
  deleteBannerPhoto,
  loadBanners,
  saveHomeAnnouncement,
  saveHomeTicker,
} from '../../lib/firestoreService';

interface AdminBroadcastPanelProps {
  config: PlatformConfig;
  users: PrivateUser[];
  onRefresh: () => Promise<void>;
  onPlatformRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const TEMPLATES: Array<{
  label: string;
  category: AppNotification['category'];
  title: string;
  message: string;
}> = [
  {
    label: 'Room ID Live',
    category: 'room',
    title: 'Room ID & Password Live!',
    message: 'Custom room credentials are now unlocked in My Matches. Join fast before lobby closes!',
  },
  {
    label: 'Match Starting',
    category: 'match',
    title: 'Tournament Starting in 15 Min',
    message: 'Get ready! Check your slot number in My Matches and keep your exact Free Fire ID ready.',
  },
  {
    label: 'Results Out',
    category: 'result',
    title: 'Match Kills & Winners Published!',
    message: 'Check the Leaderboard now to see your kills, rank points, and winning prize.',
  },
  {
    label: 'Refer & Earn ₹5',
    category: 'wallet',
    title: 'Refer & Earn ₹5 Bonus!',
    message: 'Share your referral code! When your friend deposits ₹20+, you get ₹5 bonus automatically (1-time).',
  },
];

export const AdminBroadcastPanel: React.FC<AdminBroadcastPanelProps> = ({
  config,
  users,
  onRefresh,
  onPlatformRefresh,
  onNotify,
}) => {
  const [tickerEnabled, setTickerEnabled] = useState(config.tickerEnabled !== false);
  const [tickerText, setTickerText] = useState(config.tickerText || '');
  const [tickerSaving, setTickerSaving] = useState(false);

  const [annTitle, setAnnTitle] = useState(config.announcementTitle || '');
  const [annText, setAnnText] = useState(config.announcementText || '');
  const [annImage, setAnnImage] = useState(config.announcementImageUrl || '');
  const [annUploading, setAnnUploading] = useState(false);
  const [annSaving, setAnnSaving] = useState(false);

  const [bannerList, setBannerList] = useState<BannerSlideItem[]>([]);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerUploading, setBannerUploading] = useState(false);
  const [deletingBannerId, setDeletingBannerId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<AppNotification['category']>('match');
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<string>('');

  const refreshBannerList = async (force = false) => {
    const items = await loadBanners(force);
    setBannerList(items);
  };

  useEffect(() => {
    void refreshBannerList(true);
  }, []);

  useEffect(() => {
    setTickerEnabled(config.tickerEnabled !== false);
    setTickerText(config.tickerText || '');
  }, [config.tickerEnabled, config.tickerText]);

  useEffect(() => {
    setAnnTitle(config.announcementTitle || '');
    setAnnText(config.announcementText || '');
    setAnnImage(config.announcementImageUrl || '');
  }, [config.announcementTitle, config.announcementText, config.announcementImageUrl]);

  const handleSaveTicker = async (e: React.FormEvent) => {
    e.preventDefault();
    setTickerSaving(true);
    try {
      await saveHomeTicker(config, {
        enabled: tickerEnabled,
        text: tickerText,
      });
      await onPlatformRefresh();
      onNotify(
        tickerEnabled && tickerText.trim()
          ? 'Live Scrolling Notice Bar is now ON for all players!'
          : 'Live Scrolling Notice Bar turned OFF.',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save notice bar.', 'error');
    } finally {
      setTickerSaving(false);
    }
  };

  const handleToggleTickerQuick = async () => {
    const nextEnabled = !tickerEnabled;
    setTickerEnabled(nextEnabled);
    setTickerSaving(true);
    try {
      await saveHomeTicker(config, {
        enabled: nextEnabled,
        text: tickerText,
      });
      await onPlatformRefresh();
      onNotify(
        nextEnabled ? 'Notice Bar turned ON live!' : 'Notice Bar turned OFF live!',
        'success'
      );
    } catch (err) {
      setTickerEnabled(!nextEnabled);
      onNotify(err instanceof Error ? err.message : 'Could not update notice bar.', 'error');
    } finally {
      setTickerSaving(false);
    }
  };

  const handleAddBannerPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    if (bannerList.length >= 8) {
      onNotify('Maximum 8 scrolling banner photos allowed. Delete one first.', 'error');
      e.target.value = '';
      return;
    }
    setBannerUploading(true);
    try {
      const remaining = Math.max(0, 8 - bannerList.length);
      const selected = files.slice(0, remaining);
      let nextOrder = bannerList.reduce((max, b) => Math.max(max, b.order), 0) + 1;
      for (const file of selected) {
        const compressed = await compressBannerToDataUrl(file);
        await addBannerPhoto(compressed, bannerTitle || file.name.replace(/\.[^.]+$/, ''), nextOrder);
        nextOrder += 1;
      }
      setBannerTitle('');
      await Promise.all([refreshBannerList(true), onPlatformRefresh()]);
      onNotify(
        selected.length > 1
          ? `${selected.length} photos added to Live Scrolling Banner!`
          : 'Photo added to Live Scrolling Banner!',
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add banner photo.', 'error');
    } finally {
      setBannerUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteBannerPhoto = async (id: string) => {
    setDeletingBannerId(id);
    try {
      await deleteBannerPhoto(id);
      await Promise.all([refreshBannerList(true), onPlatformRefresh()]);
      onNotify('Banner photo removed.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not remove banner photo.', 'error');
    } finally {
      setDeletingBannerId(null);
    }
  };

  const handleAnnPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnnUploading(true);
    try {
      const compressed = await compressBannerToDataUrl(file);
      setAnnImage(compressed);
      onNotify('Announcement photo attached. Click Publish Announcement to show it to all users.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not upload photo.', 'error');
    } finally {
      setAnnUploading(false);
      e.target.value = '';
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnnSaving(true);
    try {
      await saveHomeAnnouncement(config, {
        title: annTitle,
        text: annText,
        imageUrl: annImage,
      });
      await onPlatformRefresh();
      onNotify('Home Announcement published live for all players!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not publish announcement.', 'error');
    } finally {
      setAnnSaving(false);
    }
  };

  const handleResetAnnouncement = async () => {
    setAnnSaving(true);
    try {
      await saveHomeAnnouncement(config, { title: '', text: '', imageUrl: '' });
      setAnnTitle('');
      setAnnText('');
      setAnnImage('');
      await onPlatformRefresh();
      onNotify('Announcement reset to default.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not reset announcement.', 'error');
    } finally {
      setAnnSaving(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (users.length === 0) {
      onNotify('No registered players found to notify.', 'error');
      return;
    }
    setSending(true);
    setLastResult('');
    try {
      const count = await adminBroadcastNotification(
        title,
        message,
        category,
        users.map((u) => u.uid),
        false
      );
      setLastResult(`Sent "${title.trim()}" to ${count} player(s).`);
      setTitle('');
      setMessage('');
      await Promise.all([onRefresh(), onPlatformRefresh()]);
      onNotify(`Broadcast notification sent to ${count} player(s)!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send broadcast.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Live Scrolling Notice Bar (Marquee Ticker) */}
      <section className="bg-[#111115] border border-[#A3FF12]/30 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#A3FF12] font-semibold uppercase tracking-wider flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5" />
              1-Line Scrolling Marquee
            </p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-zinc-100">
              Live Scrolling Notice Bar
            </h2>
            <p className="text-xs text-zinc-400">
              Home পেজের একদম ওপরে চলমান নোটিশ দেখান (যেমন: &quot;আজ রাত ৯টায় ফ্রি ম্যাচ!&quot;)। এখান থেকেই চালু/বন্ধ করতে পারবেন।
            </p>
          </div>
          <button
            type="button"
            disabled={tickerSaving}
            onClick={() => void handleToggleTickerQuick()}
            className={`h-10 px-4 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-50 ${
              tickerEnabled
                ? 'bg-[#A3FF12]/15 border-[#A3FF12]/50 text-[#A3FF12]'
                : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                tickerEnabled ? 'bg-[#A3FF12]' : 'bg-zinc-600'
              }`}
            />
            {tickerEnabled ? 'ON (Live)' : 'OFF (Hidden)'}
          </button>
        </div>

        <form onSubmit={handleSaveTicker} className="space-y-3">
          <label className="block space-y-1">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Notice Text</span>
              <span className="font-mono text-[11px]">{tickerText.length}/240</span>
            </div>
            <input
              maxLength={240}
              value={tickerText}
              onChange={(e) => setTickerText(e.target.value)}
              placeholder='যেমন: আজ রাত ৯টায় ফ্রি Squad ম্যাচ! দ্রুত Slot বুক করুন!'
              className="w-full h-11 px-3.5 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-[#A3FF12] focus:outline-none text-sm text-zinc-100"
            />
          </label>

          {/* Live Ticker Preview */}
          <div className="space-y-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              Live Preview
            </span>
            {tickerEnabled ? (
              <div className="marquee-wrapper relative overflow-hidden rounded-xl border border-orange-500/40 bg-[#09090B] h-9 flex items-center">
                <div className="relative z-10 shrink-0 h-full px-2.5 bg-orange-500 text-zinc-950 font-display font-bold text-xs uppercase flex items-center gap-1">
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>Live</span>
                </div>
                <div className="relative flex-1 overflow-hidden">
                  {(() => {
                    const previewMsg =
                      tickerText.trim() ||
                      '⚡ Fast Deposit & Fast Payout · 100% Trusted & Instant · 24/7 Service (Auto: next match info)';
                    return (
                      <div className="animate-marquee whitespace-nowrap items-center text-xs font-semibold text-zinc-100">
                        <span className="inline-flex items-center pr-12">
                          {previewMsg}
                          <span className="mx-6 text-orange-400">•</span>
                          {previewMsg}
                          <span className="mx-6 text-orange-400">•</span>
                        </span>
                        <span className="inline-flex items-center pr-12" aria-hidden="true">
                          {previewMsg}
                          <span className="mx-6 text-orange-400">•</span>
                          {previewMsg}
                          <span className="mx-6 text-orange-400">•</span>
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>
            ) : (
              <div className="h-9 px-3 rounded-xl border border-dashed border-zinc-800 bg-[#09090B] flex items-center text-xs text-zinc-500">
                Hidden on Home page (turn ON to show live scrolling notice).
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={tickerSaving}
              className="h-10 px-5 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] disabled:opacity-50 text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {tickerSaving ? 'Saving...' : 'Save Notice Bar'}
            </button>
            <button
              type="button"
              onClick={() =>
                setTickerText('আজ রাত ৯টায় ফ্রি ম্যাচ! এখনই Slot বুক করুন 🔥')
              }
              className="h-10 px-3 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-orange-500/40 text-xs text-zinc-300 cursor-pointer"
            >
              + Sample Text
            </button>
          </div>
        </form>
      </section>

      {/* Live Home Announcement Banner Editor */}
      <section className="bg-[#111115] border border-orange-500/35 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs text-[#A3FF12] font-semibold uppercase tracking-wider flex items-center gap-1.5">
              <Megaphone className="w-3.5 h-3.5" />
              Home Banner (Visible to All Users)
            </p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-zinc-100">Home Announcement</h2>
            <p className="text-xs text-zinc-400">
              Whatever text and photo you publish here instantly shows inside the Announcement banner on every player&apos;s home page.
            </p>
          </div>
          {(config.announcementTitle || config.announcementText || config.announcementImageUrl) && (
            <button
              type="button"
              disabled={annSaving}
              onClick={handleResetAnnouncement}
              className="h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-red-500/40 text-xs text-red-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Reset Default
            </button>
          )}
        </div>

        <form onSubmit={handlePublishAnnouncement} className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Announcement Headline</span>
              <input
                maxLength={120}
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="e.g. Tonight 9 PM ₹1000 Squad Tournament!"
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Announcement Message</span>
              <textarea
                rows={3}
                maxLength={500}
                value={annText}
                onChange={(e) => setAnnText(e.target.value)}
                placeholder="Write any announcement, match timing, bonus offer, or notice for all players..."
                className="w-full p-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-xs text-zinc-100"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-100 cursor-pointer">
                <Upload className="w-4 h-4 text-orange-400" />
                {annUploading ? 'Uploading...' : annImage ? 'Change Photo' : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAnnPhotoUpload}
                  className="hidden"
                />
              </label>
              {annImage && (
                <button
                  type="button"
                  onClick={() => setAnnImage('')}
                  className="h-10 px-3 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-300 cursor-pointer"
                >
                  Remove Photo
                </button>
              )}
              <button
                type="submit"
                disabled={annSaving || annUploading}
                className="h-10 px-5 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] disabled:opacity-50 text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Megaphone className="w-3.5 h-3.5" />
                {annSaving ? 'Publishing...' : 'Publish Announcement'}
              </button>
            </div>
          </div>

          {/* Live Player Preview */}
          <div className="rounded-2xl border border-orange-500/30 bg-[#09090B] p-3.5 space-y-2.5">
            <p className="text-[10px] font-mono uppercase tracking-wider text-orange-400 font-semibold">
              Live Preview (Full Photo — How Players See It)
            </p>
            <div className="relative rounded-xl overflow-hidden border border-zinc-800 bg-zinc-950 flex items-center justify-center">
              <img
                src={annImage || ASSETS.heroBanner}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover blur-2xl scale-125 opacity-60 pointer-events-none select-none"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-black/45 via-transparent to-black/45 pointer-events-none" />
              <img
                src={annImage || ASSETS.heroBanner}
                alt="Announcement preview"
                className="relative z-10 w-full h-auto max-h-36 object-contain block mx-auto drop-shadow-[0_0_16px_rgba(0,0,0,0.65)]"
              />
            </div>
          </div>
        </form>

        {/* Extra Photos for Live Scrolling Banner Carousel */}
        <div className="pt-5 border-t border-zinc-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs text-[#A3FF12] font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <ImagePlus className="w-3.5 h-3.5" />
                Extra Scrolling Slides ({bannerList.length}/8)
              </p>
              <h3 className="text-xl font-display font-bold text-zinc-100">
                Add Photos to Live Scrolling Banner
              </h3>
              <p className="text-xs text-zinc-400">
                এখান থেকে আরও ছবি add করলে ওপরের Live Scrolling Banner-এ একের পর এক সব ছবি slide করবে।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              maxLength={100}
              value={bannerTitle}
              onChange={(e) => setBannerTitle(e.target.value)}
              placeholder="Optional photo label (e.g. Weekend Offer)"
              className="flex-1 min-w-[180px] h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-[#A3FF12] focus:outline-none text-xs text-zinc-100"
            />
            <label
              className={`h-10 px-4 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
                bannerUploading || bannerList.length >= 8 ? 'opacity-50 pointer-events-none' : ''
              }`}
            >
              <Plus className="w-4 h-4" />
              {bannerUploading ? 'Adding Photo...' : 'Add Photo'}
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAddBannerPhotos}
                disabled={bannerUploading || bannerList.length >= 8}
                className="hidden"
              />
            </label>
          </div>

          {bannerList.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-[#09090B] p-5 text-center text-xs text-zinc-500">
              এখনো কোনো অতিরিক্ত ছবি add করা হয়নি। <b>Add Photo</b> বাটনে ট্যাপ করে ১ বা একাধিক ছবি যোগ করুন।
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {bannerList.map((b, idx) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-zinc-800 bg-[#09090B] overflow-hidden flex flex-col"
                >
                  <div className="relative h-28 bg-zinc-950 flex items-center justify-center overflow-hidden">
                    <img
                      src={b.imageUrl}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 w-full h-full object-cover blur-xl scale-125 opacity-50 pointer-events-none"
                    />
                    <img
                      src={b.imageUrl}
                      alt={b.title || `Banner ${idx + 1}`}
                      className="relative z-10 w-full h-full object-contain"
                    />
                    <span className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-md bg-black/75 border border-white/15 text-[10px] font-mono font-bold text-[#A3FF12]">
                      #{idx + 1}
                    </span>
                  </div>
                  <div className="px-3 py-2 flex items-center justify-between gap-2 border-t border-zinc-800">
                    <p className="text-xs text-zinc-300 truncate">{b.title || `Banner Photo ${idx + 1}`}</p>
                    <button
                      type="button"
                      disabled={deletingBannerId === b.id}
                      onClick={() => void handleDeleteBannerPhoto(b.id)}
                      className="h-7 px-2 rounded-lg bg-red-500/15 border border-red-500/35 hover:bg-red-500/25 text-[11px] font-semibold text-red-300 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                      {deletingBannerId === b.id ? '...' : 'Delete'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="space-y-6">
        <div>
          <p className="text-xs text-orange-400 font-semibold uppercase tracking-wider">Live Player Messaging</p>
          <h2 className="text-3xl font-display font-bold text-zinc-100">Broadcast Notification Center</h2>
          <p className="text-xs text-zinc-400">
            Send a single message to every player&apos;s phone alert banner &amp; in-app notification bell instantly.
          </p>
        </div>

      {/* Quick Templates */}
      <div className="flex flex-wrap gap-2">
        {TEMPLATES.map((tpl) => (
          <button
            key={tpl.label}
            type="button"
            onClick={() => {
              setTitle(tpl.title);
              setMessage(tpl.message);
              setCategory(tpl.category);
            }}
            className="h-9 px-3 rounded-xl bg-[#111115] border border-zinc-800 hover:border-orange-500/50 text-xs font-medium text-zinc-200 cursor-pointer transition-colors"
          >
            + {tpl.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        <form
          onSubmit={handleSend}
          className="lg:col-span-3 bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-display font-bold text-zinc-100 flex items-center gap-2">
              <BellRing className="w-4 h-4 text-[#A3FF12]" />
              Compose Broadcast
            </h3>
            <span className="text-xs font-mono text-[#A3FF12] bg-[#A3FF12]/10 border border-[#A3FF12]/30 px-2.5 py-1 rounded-lg">
              {users.length} player{users.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 block space-y-1">
              <span className="text-xs text-zinc-400">Notification Title *</span>
              <input
                required
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Tonight 9 PM Squad Tournament Live!"
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AppNotification['category'])}
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-zinc-800 text-xs text-zinc-100"
              >
                <option value="room">Room Alert</option>
                <option value="match">Match Update</option>
                <option value="result">Results</option>
                <option value="wallet">Wallet / Bonus</option>
                <option value="announcement">General Alert</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Message *</span>
            <textarea
              required
              rows={4}
              maxLength={500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your message for all FF ADDA players..."
              className="w-full p-3 rounded-xl bg-[#09090B] border border-zinc-800 focus:border-orange-500 focus:outline-none text-sm text-zinc-100"
            />
            <span className="text-[10px] text-zinc-500">{message.length}/500 characters</span>
          </label>



          <button
            type="submit"
            disabled={sending || users.length === 0}
            className="h-11 px-6 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-sm inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {sending ? 'Sending to all players...' : `Send to All (${users.length}) Players`}
          </button>

          {lastResult && (
            <p className="text-xs text-[#A3FF12] bg-[#A3FF12]/10 border border-[#A3FF12]/30 rounded-xl px-3 py-2">
              {lastResult}
            </p>
          )}
        </form>

        {/* Live Phone Preview + Honest Technical Note */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-5 space-y-3">
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Phone Alert Preview</p>
            <div className="rounded-2xl bg-[#09090B] border border-zinc-700 p-3.5 flex items-start gap-3 shadow-lg">
              <img
                src="/pwa-192x192.png"
                alt="FF ADDA"
                className="w-9 h-9 rounded-xl border border-zinc-700 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-500">
                  <span className="font-semibold text-orange-400">FF ADDA</span>
                  <span>now</span>
                </div>
                <p className="text-xs font-bold text-zinc-100 truncate mt-0.5">
                  {title.trim() || 'Your Notification Title'}
                </p>
                <p className="text-[11px] text-zinc-400 leading-snug mt-0.5 line-clamp-3">
                  {message.trim() || 'Your broadcast message preview will appear on players’ phones here.'}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 flex items-start gap-2.5 text-[11px] text-zinc-400 leading-relaxed">
            <Info className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
            <p>
              Every player immediately receives this in their <strong className="text-zinc-200">Notifications Bell</strong>. Players who tap <strong className="text-zinc-200">Allow Notifications</strong> also get a live OS/phone popup notification banner whenever FF ADDA is open in their browser or app.
            </p>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
