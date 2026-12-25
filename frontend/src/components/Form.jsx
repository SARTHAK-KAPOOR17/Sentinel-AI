import { createContext, use, useId } from 'react';

// Forms on a glass card have large, light fields. In a panel they are small and dark.
export const FormLook = createContext('panel');
const FIELDS = {
  glass: 'min-h-15 rounded-3xl border-sky-300/20 bg-[#dce8f8] px-4 text-slate-900 placeholder:text-slate-600',
  panel: 'min-h-11 rounded-[10px] border-edge bg-[#0b1424] px-3 text-ink placeholder:text-slate-400'
};

function Labelled({ label, hint, children }) {
  const look = use(FormLook);
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className={look === 'glass' ? 'space-y-2.5' : 'space-y-1.5'}>
      <label htmlFor={id} className="block font-semibold text-slate-300">{label}</label>
      {children({ id, 'aria-describedby': hintId, className: `block w-full border ${FIELDS[look]}` })}
      {hint ? <p id={hintId} className="text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

export function Field({ label, hint, ...props }) {
  return <Labelled label={label} hint={hint}>{(field) => <input {...field} {...props} />}</Labelled>;
}

export function Choice({ label, hint, options, ...props }) {
  return (
    <Labelled label={label} hint={hint}>
      {(field) => (
        <select {...field} {...props}>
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
  return <p role="alert" className="rounded-xl border border-rose-400/40 bg-rose-400/12 px-4 py-3 text-rose-100">{error.message ?? error}</p>;
}

// Hands the values of a form's fields to the given function.
export const onSubmit = (send) => (event) => {
  event.preventDefault();
  send(Object.fromEntries(new FormData(event.currentTarget)));
};
