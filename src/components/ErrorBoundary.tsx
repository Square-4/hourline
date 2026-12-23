import { Component, ReactNode } from 'react';

/** If drawing ever fails, say so instead of leaving a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash" role="alert">
        <h1>Something went wrong</h1>
        <p>Your saved events are still in this browser.</p>
        <button className="btn btn-primary" onClick={() => location.assign(location.pathname)}>
          Reload Hourline
        </button>
      </div>
    );
  }
}
