import { useId } from 'react';

// One part of a page, with its name and, beside it, a number, state or button. The kind
// is part of its name for screen readers, because several of them show one server.
export default function Panel({ kind, text, title, aside, className = '', children, ...props }) {
  const id = useId();
  return (
    <section aria-labelledby={`${id}-kind ${id}`} className={`min-w-0 ${className}`} {...props}>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          {kind ? <span id={`${id}-kind`} className="sr-only">{kind}</span> : null}
          <h2 id={id} className="widish text-[1.75rem] leading-[1.15] font-bold wrap-anywhere">{title}</h2>
          {text ? <p className="mt-2 max-w-[62ch] text-muted">{text}</p> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

// A box for something that has to stand out from the page.
export const boxClass = 'rounded-[10px] bg-surface';
// Rows below each other, with a line between them.
export const rowsClass = 'divide-y divide-line border-y border-line';
