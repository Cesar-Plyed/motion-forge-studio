import React from 'react';

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="m-auto max-w-md p-6 text-sm text-slate-200">
        <p className="font-semibold mb-2">No se pudo dibujar esta vista.</p>
        <p className="text-slate-400 mb-3">{this.state.error.message}</p>
        <button onClick={() => this.setState({ error: null })} className="px-3 py-1.5 rounded bg-indigo-600 text-white">
          Reintentar
        </button>
      </div>
    );
  }
}
