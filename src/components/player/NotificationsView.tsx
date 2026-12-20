import React, { useState } from 'react';
import { ArrowLeft, Bell, BellRing, CheckCheck, Trash2 } from 'lucide-react';
import { doc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import type { AppNotification } from '../../types';
import { formatDateTime } from '../../lib/constants';
import {
  getPhoneNotificationPermission,
  requestPhoneNotificationPermission,
  showPhoneNotification,
  type PhoneNotifPermission,
} from '../../lib/phoneNotifications';

interface NotificationsViewProps {
  notifications: AppNotification[];
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onBack,
  onRefresh,
  onNotify,
}) => {
  const [perm, setPerm] = useState<PhoneNotifPermission>(() => getPhoneNotificationPermission());
  const [busyAll, setBusyAll] = useState(false);

  const handleEnablePhoneNotifs = async () => {
    const result = await requestPhoneNotificationPermission();
    setPerm(result);
    if (result === 'granted') {
      await showPhoneNotification(
        'FF ADDA Alerts Active!',
        'You will receive live phone alerts for Admin broadcasts, Room IDs, deposits, and match kills.',
        'ff-adda-enabled'
      );
      onNotify?.('Phone notifications enabled!', 'success');
    } else if (result === 'denied') {
      onNotify?.('Notifications blocked in browser settings. Please allow them to get alerts.', 'error');
    }
  };

  const markRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
      await onRefresh();
    } catch {
      onNotify?.('Could not update notification right now.', 'error');
    }
  };

  const markAllRead = async () => {
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    setBusyAll(true);
    try {
      const batch = writeBatch(db);
      unread.forEach((n) => batch.update(doc(db, 'notifications', n.id), { read: true }));
      await batch.commit();
      await onRefresh();
      onNotify?.('All notifications marked read.', 'info');
    } catch {
      onNotify?.('Could not mark notifications read. Check internet.', 'error');
    } finally {
      setBusyAll(false);
    }
  };

  const removeItem = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'notifications', id));
      await onRefresh();
    } catch {
      onNotify?.('Could not delete notification right now.', 'error');
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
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
            <h1 className="text-3xl font-display font-bold text-zinc-100">Notifications</h1>
            <p className="text-xs text-zinc-400">
              Admin broadcasts, room access alerts, wallet updates, kills &amp; referral bonuses.
            </p>
          </div>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            disabled={busyAll}
            onClick={markAllRead}
            className="h-9 px-3.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-[#A3FF12] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            Mark All Read ({unreadCount})
          </button>
        )}
      </div>

      {/* Phone Notification Permission Banner */}
      <div className="bg-[#111115] border border-orange-500/35 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <BellRing className={`w-5 h-5 shrink-0 ${perm === 'granted' ? 'text-[#A3FF12]' : 'text-orange-400'}`} />
          <div className="text-xs">
            <p className="font-semibold text-zinc-100">
              {perm === 'granted'
                ? 'Phone Notifications Enabled'
                : perm === 'denied'
                  ? 'Phone Notifications Blocked'
                  : perm === 'unsupported'
                    ? 'In-App Alerts Active'
                    : 'Enable Live Phone Notifications'}
            </p>
            <p className="text-zinc-400 mt-0.5">
              {perm === 'granted'
                ? 'Admin broadcast messages, Room IDs & kill updates will pop up on your device.'
                : perm === 'denied'
                  ? 'Open browser site settings and allow Notifications for FF ADDA.'
                  : 'Get instant alerts on your phone when Admin sends a message or match Room ID.'}
            </p>
          </div>
        </div>
        {perm === 'default' && (
          <button
            type="button"
            onClick={handleEnablePhoneNotifs}
            className="h-9 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs shrink-0 cursor-pointer"
          >
            Allow Notifications
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl p-10 text-center space-y-2">
          <Bell className="w-7 h-7 text-zinc-600 mx-auto" />
          <p className="text-sm text-zinc-300">You have no notifications yet</p>
        </div>
      ) : (
        <div className="bg-[#111115] border border-zinc-800 rounded-2xl divide-y divide-zinc-800">
          {notifications.map((n) => (
            <div key={n.id} className="p-4 flex items-start justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                  <span className="capitalize text-orange-400">{n.category}</span>
                  <span>·</span>
                  <span>{formatDateTime(n.createdAt)}</span>
                  {!n.read && <span className="text-[#A3FF12] font-semibold">· New</span>}
                </div>
                <p className="text-sm font-semibold text-zinc-100">{n.title}</p>
                <p className="text-xs text-zinc-400 leading-relaxed">{n.message}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    aria-label="Mark as read"
                    className="p-2 rounded-lg text-zinc-400 hover:text-[#A3FF12] hover:bg-zinc-800 cursor-pointer"
                  >
                    <CheckCheck className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeItem(n.id)}
                  aria-label="Delete notification"
                  className="p-2 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-zinc-800 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
