import React from 'react';
import { button, CARD, CARD_TITLE } from './ui';

interface State {
  error: Error | null;
}

/** Shows the error instead of a blank page if rendering fails. */
export default class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-screen bg-violet-950 text-violet-100 flex items-center justify-center p-6">
        <div className={`max-w-lg ${CARD} p-6 space-y-3`}>
          <h1 className={CARD_TITLE}>Something went wrong</h1>
          <pre className="text-xs text-slate-300 whitespace-pre-wrap break-words">{this.state.error.message}</pre>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => this.setState({ error: null })} className={button('primary', 'md')}>
              Try again
            </button>
            <button
              onClick={() => {
                localStorage.removeItem('dl-commander-config');
                location.reload();
              }}
              className={button('quietDanger', 'md')}
            >
              Reset saved settings and reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
