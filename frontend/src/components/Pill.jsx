const LOOKS = {
  healthy: 'bg-slate-200 text-slate-700',
  warning: 'bg-orange-100 text-orange-800',
  critical: 'bg-red-800 text-white',
  offline: 'bg-slate-600 text-slate-50',
  pending: 'bg-slate-600 text-slate-50'
};

// A state in one word. Without a word of its own, it shows the name of the state.
export default function Pill({ state, children = state }) {
  return <span className={`inline-flex min-h-6.5 shrink-0 items-center rounded-full px-2.5 text-sm font-extrabold ${LOOKS[state.toLowerCase()]}`}>{children}</span>;
}
