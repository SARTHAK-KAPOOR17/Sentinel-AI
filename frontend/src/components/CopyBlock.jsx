import { useState } from 'react';
import Button from './Button.jsx';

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
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <div className="flex items-center justify-between gap-4 border-b border-line py-1.5 pr-1.5 pl-4">
        <span className="font-semibold">{label}</span>
        <Button onClick={copy} aria-label={`${state}: ${label}`} className="min-h-9">{state}</Button>
      </div>
      <pre className="px-4 py-3 font-mono text-sm leading-6 wrap-anywhere whitespace-pre-wrap">{text}</pre>
    </div>
  );
}
