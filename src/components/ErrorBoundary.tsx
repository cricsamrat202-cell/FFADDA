import React from 'react';
import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Unexpected issue occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary recovered:', error);
  }

  handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      let friendly = 'A temporary glitch occurred. Tap Try Again to continue without losing your data.';
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed.error && /offline|unavailable|network/i.test(parsed.error)) {
          friendly = 'Network connection is weak right now. Check your internet and tap Try Again.';
        } else if (parsed.error) {
          friendly = 'Could not sync data right now. Please try again in a moment.';
        }
      } catch {
        if (/offline|unavailable|network|fetch/i.test(this.state.message)) {
          friendly = 'Network connection is weak right now. Check your internet and tap Try Again.';
        }
      }

      return (
        <div className="min-h-screen bg-[#09090B] text-zinc-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#111115] border border-zinc-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-orange-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-2xl font-display font-bold tracking-wide">Quick Recovery</h1>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">{friendly}</p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#A3FF12] hover:bg-[#b5ff3b] text-zinc-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                Try Again
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-semibold text-sm transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Reload App
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
