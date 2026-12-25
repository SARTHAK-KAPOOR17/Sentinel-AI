const PILL = 'rounded-full px-4 font-extrabold';
const BOX = 'rounded-[10px] px-4 font-bold';
const LOOKS = {
  primary: `${PILL} bg-blue-600 text-white hover:bg-blue-700 hover:shadow-[0_0_24px_rgb(59_130_246/0.45)]`,
  plain: `${PILL} border border-white/10 bg-white/5 text-ink hover:bg-white/12`,
  panel: `${BOX} border border-sky-400/40 bg-sky-400/12 text-sky-100 hover:bg-sky-400/25`,
  danger: `${BOX} border border-red-400/50 bg-red-400/12 text-red-200 hover:bg-red-400/25`,
  // The one button that matters on a page before signing in.
  bright: 'min-h-15 w-full rounded-3xl bg-linear-135 from-[#22b8cf] via-[#2dd4bf] to-[#3b82f6] px-6 font-bold text-[#032029] hover:brightness-110'
};

// Also for links that look like a button.
export const buttonClass = (look = 'plain') =>
  `inline-flex min-h-10 items-center justify-center gap-2 transition duration-200 disabled:cursor-wait disabled:opacity-60 ${LOOKS[look]}`;

export const linkClass = 'font-semibold text-accent underline decoration-1 underline-offset-4 hover:decoration-2';

export default function Button({ look, isBusy = false, className = '', ...props }) {
  return <button type="button" disabled={isBusy} className={`${buttonClass(look)} ${className}`} {...props} />;
}
