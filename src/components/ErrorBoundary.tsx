import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Ein unerwarteter Fehler ist aufgetreten.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="lasse-shell min-h-screen flex items-center justify-center p-6">
          <div className="glass-panel max-w-lg w-full p-7 text-center space-y-4">
            <h1 className="text-xl font-bold text-white">Etwas ist schiefgelaufen</h1>
            <p className="text-sm text-[#c7d6f5] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="lasse-cta-btn px-6 py-2.5 rounded-full text-sm font-semibold text-white cursor-pointer"
            >
              Seite neu laden
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
