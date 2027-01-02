import useTitle from '../lib/useTitle.js';
import { FormLook } from './Form.jsx';

// Holds every page before signing in.
export default function Card({ tab, title, text, isWide = false, children }) {
  useTitle(tab ?? title);
  return (
    <div className={`w-full rounded-xl bg-surface p-6 sm:p-8 ${isWide ? 'max-w-3xl' : 'max-w-[27rem]'}`}>
      <h1 className="widish text-[1.75rem] leading-tight font-bold">{title}</h1>
      {text ? <p className="mt-2 text-muted">{text}</p> : null}
      {children ? <div className="mt-5 space-y-4"><FormLook value="large">{children}</FormLook></div> : null}
    </div>
  );
}
