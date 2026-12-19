import React from 'react';
import { Send } from 'lucide-react';
import { buildTelegramUrl } from '../lib/constants';

interface WhatsAppWidgetProps {
  number: string;
  defaultMessage: string;
}

export const WhatsAppWidget: React.FC<WhatsAppWidgetProps> = ({ number }) => {
  const tgHref = buildTelegramUrl(number);

  return (
    <div className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40">
      <a
        href={tgHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Join Telegram Help Group"
        title="Join Telegram Help Group"
        className="animate-float-gentle group inline-flex items-center gap-2 h-12 md:h-14 px-4 md:px-5 rounded-full bg-[#229ED9] hover:bg-[#1e8ec4] text-white shadow-lg shadow-black/50 transition-transform active:scale-95"
      >
        <Send className="w-5 h-5 md:w-6 md:h-6 -translate-x-0.5 translate-y-0.5 shrink-0" strokeWidth={2.2} />
        <span className="text-xs font-bold tracking-wide hidden sm:inline">Help Group</span>
      </a>
    </div>
  );
};
