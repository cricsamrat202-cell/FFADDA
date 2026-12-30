import React, { createContext, useContext, useEffect, useState } from 'react';
import { Check, Palette } from 'lucide-react';

export type AppThemeId = 'crimson' | 'aurora' | 'ember' | 'cyber' | 'royal' | 'emerald';

export interface ThemeOption {
  id: AppThemeId;
  name: string;
  swatch: string;
  accent: string;
  bg: string;
  metaTheme: string;
}

export const APP_THEMES: ThemeOption[] = [
  {
    id: 'crimson',
    name: 'Crimson Gold',
    swatch: '#FF1E56',
    accent: '#FFD600',
    bg: '#0D060A',
    metaTheme: '#0D060A',
  },
  {
    id: 'aurora',
    name: 'Neon Sunset',
    swatch: '#FF2E93',
    accent: '#00E5FF',
    bg: '#080614',
    metaTheme: '#080614',
  },
  {
    id: 'ember',
    name: 'Fire Orange',
    swatch: '#FF6B00',
    accent: '#A3FF12',
    bg: '#09090B',
    metaTheme: '#09090B',
  },
  {
    id: 'cyber',
    name: 'Cyber Blue',
    swatch: '#00D4FF',
    accent: '#38BDF8',
    bg: '#050B16',
    metaTheme: '#050B16',
  },
  {
    id: 'royal',
    name: 'Royal Purple',
    swatch: '#B042FF',
    accent: '#FF4DA6',
    bg: '#0B0617',
    metaTheme: '#0B0617',
  },
  {
    id: 'emerald',
    name: 'Emerald Green',
    swatch: '#00E676',
    accent: '#A3FF12',
    bg: '#04120C',
    metaTheme: '#04120C',
  },
];

const THEME_STORAGE_KEY = 'ffadda_color_theme_v2';
const VALID_THEMES = new Set<AppThemeId>(['crimson', 'aurora', 'ember', 'cyber', 'royal', 'emerald']);

function readInitialTheme(): AppThemeId {
  if (typeof window === 'undefined') return 'crimson';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY) as AppThemeId | null;
    return saved && VALID_THEMES.has(saved) ? saved : 'crimson';
  } catch {
    return 'crimson';
  }
}

interface ThemeContextValue {
  theme: AppThemeId;
  setTheme: (next: AppThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'crimson',
  setTheme: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<AppThemeId>(() => readInitialTheme());

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', theme);
    const option = APP_THEMES.find((item) => item.id === theme) || APP_THEMES[0];
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', option.metaTheme);
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const setTheme = (next: AppThemeId) => {
    if (!VALID_THEMES.has(next)) return;
    setThemeState(next);
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

interface ThemeSelectorProps {
  compact?: boolean;
  strip?: boolean;
}

export const ThemeSelector: React.FC<ThemeSelectorProps> = ({ compact = false, strip = false }) => {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);

  if (compact) {
    const active = APP_THEMES.find((item) => item.id === theme) || APP_THEMES[0];
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="h-8 px-2 rounded-lg bg-zinc-900 border border-zinc-700 hover:border-orange-500/60 inline-flex items-center gap-1.5 text-xs text-zinc-200 cursor-pointer transition-colors"
          title="Theme"
          aria-label="Change color theme"
        >
          <span
            className="w-3 h-3 rounded-full border border-white/30 shrink-0"
            style={{ background: `linear-gradient(135deg, ${active.swatch} 50%, ${active.accent} 50%)` }}
          />
          <Palette className="w-3 h-3 text-zinc-300" />
        </button>

        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <div className="absolute right-0 mt-1.5 z-50 w-44 rounded-xl bg-[#111115] border border-zinc-700 shadow-2xl p-1 space-y-0.5">
              {APP_THEMES.map((opt) => {
                const isSelected = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTheme(opt.id);
                      setOpen(false);
                    }}
                    className={`w-full px-2 py-1.5 rounded-lg text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected ? 'bg-zinc-800 text-zinc-100 font-semibold' : 'text-zinc-300 hover:bg-zinc-900'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0"
                        style={{ background: `linear-gradient(135deg, ${opt.swatch} 50%, ${opt.accent} 50%)` }}
                      />
                      <span className="truncate">{opt.name}</span>
                    </span>
                    {isSelected && <Check className="w-3 h-3 text-orange-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    );
  }

  if (strip) {
    return (
      <div className="rounded-lg bg-[#09090B] border border-zinc-800 px-2.5 py-1.5 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-zinc-400 inline-flex items-center gap-1.5 shrink-0">
          <Palette className="w-3 h-3 text-orange-400" />
          Theme
        </span>
        <div className="flex items-center gap-1.5">
          {APP_THEMES.map((opt) => {
            const isSelected = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                title={opt.name}
                aria-label={opt.name}
                className={`w-5 h-5 rounded-full border flex items-center justify-center cursor-pointer transition-transform ${
                  isSelected ? 'border-white scale-110 ring-1 ring-white/40' : 'border-zinc-700 opacity-80 hover:opacity-100'
                }`}
                style={{ background: `linear-gradient(135deg, ${opt.swatch} 52%, ${opt.accent} 100%)` }}
              >
                {isSelected && <Check className="w-2.5 h-2.5 text-zinc-950 stroke-[3.5]" />}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#111115] border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between gap-3">
      <div className="flex items-center gap-1.5 min-w-0">
        <Palette className="w-3.5 h-3.5 text-orange-400 shrink-0" />
        <span className="text-xs font-semibold text-zinc-200">Theme</span>
      </div>
      <div className="flex items-center gap-2">
        {APP_THEMES.map((opt) => {
          const isSelected = theme === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTheme(opt.id)}
              title={opt.name}
              aria-label={opt.name}
              className={`w-6 h-6 rounded-full border flex items-center justify-center cursor-pointer transition-transform ${
                isSelected
                  ? 'border-white scale-110 ring-2 ring-orange-500/40'
                  : 'border-zinc-700 opacity-80 hover:opacity-100'
              }`}
              style={{ background: `linear-gradient(135deg, ${opt.swatch} 52%, ${opt.accent} 100%)` }}
            >
              {isSelected && <Check className="w-3 h-3 text-zinc-950 stroke-[3.5]" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};
