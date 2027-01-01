const BOX = 'rounded-md px-4 font-semibold';
const PLAIN = `${BOX} border border-line text-ink hover:bg-wash`;
const LOOKS = {
  primary: `${BOX} bg-accent text-night hover:brightness-110`,
  plain: PLAIN,
  panel: PLAIN,
  // For trying out a failure.
  break: `${BOX} border border-warn text-ink hover:bg-wash aria-pressed:bg-warn aria-pressed:text-night`,
  danger: `${BOX} border border-bad text-bad hover:bg-bad hover:text-night`,
  // The one button that matters on a page before signing in.
  bright: 'min-h-11 w-full rounded-md bg-accent px-6 font-semibold text-night hover:brightness-110'
};

// Also for links that look like a button.
export const buttonClass = (look = 'plain') =>
  `inline-flex min-h-10.5 items-center justify-center gap-2 leading-tight transition-colors duration-150 disabled:cursor-default disabled:opacity-60 ${LOOKS[look]}`;

export const linkClass = 'font-semibold text-accent underline decoration-1 underline-offset-4 hover:decoration-2';

export default function Button({ look, isBusy = false, className = '', ...props }) {
  return <button type="button" disabled={isBusy} className={`${buttonClass(look)} ${className}`} {...props} />;
}
