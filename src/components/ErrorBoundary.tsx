import React, { Component, ErrorInfo, ReactNode } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { friendlyError } from '../utils/friendlyError';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in Dcoine app:', error, errorInfo);
  }

  private handleReset = () => {
    try {
      localStorage.removeItem('dcoine_app_active_user');
    } catch {}
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  private handleGoHome = () => {
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center">
              <img src="/logo.png" alt="Dcoine logo" className="w-11 h-11 object-contain" />
            </div>
            <div>
              <div className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-3">
                Something went wrong
              </div>
              <h2 className="text-lg font-bold text-white">We're sorry for the hiccup</h2>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Something unexpected happened while loading Dcoine. Your account and funds are
                safe. Please try reloading the page, or head back to the home page.
              </p>
              <p className="text-[10px] text-slate-500 mt-2">
                {friendlyError(this.state.error, 'An unexpected rendering error occurred.')}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                onClick={this.handleReset}
                className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload Page</span>
              </button>
              <button
                onClick={this.handleGoHome}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-600 text-slate-200 font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Home</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
