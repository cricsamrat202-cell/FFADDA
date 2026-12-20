import React from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface ToastProps {
  items: ToastMessage[];
  onDismiss: (id: number) => void;
}

export const ToastStack: React.FC<ToastProps> = ({ items, onDismiss }) => {
  if (items.length === 0) return null;
  return (
    <div className="fixed top-16 right-4 z-50 flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)]">
      {items.map((item) => (
        <div
          key={item.id}
          role="status"
          className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs shadow-xl bg-[#111115] overflow-hidden ${
            item.tone === 'success'
              ? 'border-[#A3FF12]/40 text-zinc-100'
              : item.tone === 'error'
                ? 'border-red-500/40 text-red-200'
                : 'border-zinc-700 text-zinc-200'
          }`}
        >
          {item.tone === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#A3FF12] shrink-0 mt-0.5" />
          )}
          <span className="flex-1 min-w-0 break-words leading-relaxed">{item.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(item.id)}
            aria-label="Dismiss notification"
            className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
