// A few choices beside each other, of which one is active.
export default function Segments({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap rounded-2xl border border-white/12 bg-slate-950/40 p-1">
      {Object.entries(options).map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          className="min-h-8.5 rounded-xl px-1.75 font-medium whitespace-nowrap text-muted transition hover:text-ink aria-pressed:bg-cyan-400/20 aria-pressed:text-cyan-100 sm:px-3"
        >
          {text}
        </button>
      ))}
    </div>
  );
}
