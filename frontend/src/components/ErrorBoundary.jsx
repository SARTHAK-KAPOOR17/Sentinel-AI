import { Component } from 'react';
import Button from './Button.jsx';

export default class ErrorBoundary extends Component {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  render() {
    if (!this.state.hasFailed) return this.props.children;
    return (
      <main className="mx-auto max-w-xl space-y-4 px-4 py-24">
        <h1 className="text-3xl font-semibold">This page has stopped working.</h1>
        <p className="text-lg text-muted">Your servers are still being watched. Load the page again to carry on.</p>
        <Button look="primary" onClick={() => window.location.reload()}>Load again</Button>
      </main>
    );
  }
}
