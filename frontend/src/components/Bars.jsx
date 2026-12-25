// Upright bars from 0 to 100 percent. Each one grows and shrinks by moving behind the
// edge of its frame, which costs the browser nothing.
export function Bar({ value, color, width = 'w-full' }) {
  return (
    <span className={`relative block h-full overflow-hidden ${width}`}>
      <span
        className={`absolute inset-0 translate-y-(--rest) rounded-t-md bg-current transition-transform duration-1000 ease-out starting:translate-y-full ${color}`}
        style={{ '--rest': `${100 - Math.min(100, value || 0)}%` }}
      />
    </span>
  );
}

const GRID = [100, 75, 50, 25, 0];
export function Grid({ height, children }) {
  return (
    <div className="grid grid-cols-[2.75rem_1fr]">
      <div className={`relative text-right text-sm text-muted ${height}`} aria-hidden="true">
        {GRID.map((value) => <span key={value} className="absolute right-2.5 -translate-y-1/2 tabular-nums" style={{ top: `${100 - value}%` }}>{value}%</span>)}
      </div>
      <div className="relative min-w-0">
        <div className={`absolute inset-x-0 top-0 ${height}`} aria-hidden="true">
          {GRID.map((value) => <div key={value} className="absolute inset-x-0 border-t border-dashed border-slate-700" style={{ top: `${100 - value}%` }} />)}
        </div>
        {children}
      </div>
    </div>
  );
}
