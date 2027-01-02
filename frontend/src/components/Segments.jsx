// A few choices beside each other, of which one is active.
export default function Segments({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1.5">
      {Object.entries(options).map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          className="min-h-10 rounded-md border border-line px-2.5 font-semibold whitespace-nowrap transition-colors hover:bg-wash aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-night sm:px-3.5"
        >
          {text}
        </button>
      ))}
    </div>
  );
}
