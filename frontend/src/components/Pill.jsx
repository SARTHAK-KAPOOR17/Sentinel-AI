const LOOKS = {
  healthy: { color: 'text-good', sign: '●' },
  warning: { color: 'text-warn', sign: '▲' },
  critical: { color: 'text-bad', sign: '■' },
  offline: { color: 'text-muted', sign: '○' },
  pending: { color: 'text-muted', sign: '○' }
};

// A state in one word. Each has a sign of its own, for whoever cannot tell the colours
// apart. Without a word of its own, it shows the name of the state. In a narrow place the
// word is only for screen readers.
export default function Pill({ state, isShort = false, children = state[0].toUpperCase() + state.slice(1) }) {
  const { color, sign } = LOOKS[state.toLowerCase()];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 font-semibold ${color}`}>
      <span className="text-xs" aria-hidden="true">{sign}</span>
      {isShort ? <span className="sr-only">{children}</span> : children}
    </span>
  );
}
