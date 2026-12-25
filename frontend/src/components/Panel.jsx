import { useId } from 'react';

const LOOKS = {
  plain: { panel: 'rounded-[18px] bg-surface p-5 sm:p-6', eyebrow: 'eyebrow', title: 'text-[1.55rem] leading-tight' },
  lit: { panel: 'lit rounded-[2rem] p-5 sm:p-6', eyebrow: 'caption', title: 'mt-1.5 text-2xl font-semibold' }
};

// One part of the dashboard, with its name and, beside it, a number, state or button.
// Its kind is part of its name for screen readers, because two of them show one server.
export default function Panel({ look = 'plain', eyebrow, title, aside, className = 'reveal', children, ...props }) {
  const id = useId();
  const { panel, eyebrow: eyebrowClass, title: titleClass } = LOOKS[look];
  return (
    <section aria-labelledby={`${id}-kind ${id}`} className={`min-w-0 border border-line ${panel} ${className}`} {...props}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {eyebrow ? <p id={`${id}-kind`} className={eyebrowClass}>{eyebrow}</p> : null}
          <h2 id={id} className={`wrap-anywhere ${titleClass}`}>{title}</h2>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

// A small box inside a panel.
export const boxClass = 'rounded-lg border border-slate-400/15 bg-inset';
