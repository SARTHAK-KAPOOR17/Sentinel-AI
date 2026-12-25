// As tall as the screen, so that nothing below it is visible yet. It would jump when
// the content arrives.
export default function Loading() {
  return <p role="status" className="grid min-h-dvh animate-late place-items-center text-lg text-muted">Loading…</p>;
}
