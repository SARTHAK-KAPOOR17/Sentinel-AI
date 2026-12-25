import { useId } from 'react';

const inputClass = 'block min-h-11 w-full rounded-lg border border-edge bg-surface px-3 text-ink placeholder:text-muted';

function Labelled({ label, hint, children }) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-semibold">{label}</label>
      {children({ id, 'aria-describedby': hintId })}
      {hint ? <p id={hintId} className="text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

export function Field({ label, hint, ...props }) {
  return <Labelled label={label} hint={hint}>{(ids) => <input className={inputClass} {...ids} {...props} />}</Labelled>;
}

export function Choice({ label, hint, options, ...props }) {
  return (
    <Labelled label={label} hint={hint}>
      {(ids) => (
        <select className={inputClass} {...ids} {...props}>
          {options.map((option) => <option key={option}>{option}</option>)}
        </select>
      )}
    </Labelled>
  );
}

export function Checkbox({ label, hint, ...props }) {
  const id = useId();
  return (
    <div className="grid grid-cols-[auto_1fr] items-start gap-x-3">
      <input id={id} type="checkbox" aria-describedby={hint ? `${id}-hint` : undefined} className="mt-0.5 size-5 accent-accent" {...props} />
      <label htmlFor={id} className="font-semibold">{label}</label>
      {hint ? <p id={`${id}-hint`} className="col-start-2 text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

// Says what went wrong with the last attempt, also to screen readers.
export function FormError({ error }) {
  if (!error) return null;
  return <p role="alert" className="rounded-lg border border-bad px-3 py-2 text-bad-text">{error.message ?? error}</p>;
}

// Hands the values of a form's fields to the given function.
export const onSubmit = (send) => (event) => {
  event.preventDefault();
  send(Object.fromEntries(new FormData(event.currentTarget)));
};
