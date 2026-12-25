const LOOKS = {
  primary: 'bg-accent text-on-accent hover:bg-accent-strong',
  secondary: 'border border-edge bg-surface text-ink hover:bg-wash',
  danger: 'border border-bad bg-surface text-bad-text hover:bg-bad-band hover:text-on-bad'
};

// Also for links that look like a button.
export const buttonClass = (look = 'secondary') =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 font-semibold disabled:opacity-60 ${LOOKS[look]}`;

export const linkClass = 'font-semibold text-accent underline decoration-1 underline-offset-4 hover:decoration-2';

export default function Button({ look, isBusy = false, className = '', ...props }) {
  return <button type="button" disabled={isBusy} className={`${buttonClass(look)} ${className}`} {...props} />;
}
