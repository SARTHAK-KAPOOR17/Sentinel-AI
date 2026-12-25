import Button from './Button.jsx';
import Page from './Page.jsx';

// As tall as the screen, so that nothing below it is visible yet. It would jump when
// the content arrives.
export default function Loading() {
  return <p role="status" className="mx-auto min-h-dvh max-w-6xl animate-late px-4 py-10 text-lg text-muted sm:px-6">Loading…</p>;
}

export function LoadError({ title, error, onRetry }) {
  return <Page title={title} text={error.message} actions={<Button look="primary" onClick={onRetry}>Try again</Button>} />;
}
