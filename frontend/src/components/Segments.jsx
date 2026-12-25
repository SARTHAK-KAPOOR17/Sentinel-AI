// A few choices beside each other, of which one is active.
export default function Segments({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-edge bg-surface p-0.5">
      {Object.entries(options).map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          className="min-h-10 rounded-md px-3 whitespace-nowrap not-aria-pressed:hover:bg-wash aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-on-accent"
        >
          {text}
        </button>
      ))}
    </div>
  );
}
