import { useState } from 'react';
import Button from './Button.jsx';
import { boxClass } from './Panel.jsx';

export default function CopyBlock({ label, text }) {
  const [state, setState] = useState('Copy');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('Copied');
    } catch {
      setState('Select the text to copy it');
    }
    setTimeout(() => setState('Copy'), 3000);
  };

  return (
    <div className={`overflow-hidden ${boxClass}`}>
      <div className="flex items-center justify-between gap-4 border-b border-slate-400/15 py-1.5 pr-1.5 pl-4">
        <span className="font-semibold text-muted">{label}</span>
        <Button look="panel" onClick={copy} aria-label={`${state}: ${label}`}>{state}</Button>
      </div>
      <pre className="px-4 py-3 font-mono text-sm leading-6 wrap-anywhere whitespace-pre-wrap text-slate-200">{text}</pre>
    </div>
  );
}
