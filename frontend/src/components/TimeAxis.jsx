// Marks at round times below or above a chart. A label that does not fit beside its
// mark any more moves to a second line, which is not visible. So nothing has to be
// measured, and nothing sticks out on small screens.
export default function TimeAxis({ marks }) {
  return marks.map(({ position, label }) => (
    <span key={position} className="absolute right-0 h-5 overflow-hidden border-l border-edge leading-5" style={{ left: `${position * 100}%` }}>
      <span className="inline-block" /> <span className="inline-block whitespace-nowrap">{label}</span>
    </span>
  ));
}
