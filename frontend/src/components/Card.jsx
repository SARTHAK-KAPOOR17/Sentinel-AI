import useTitle from '../lib/useTitle.js';
import { FormLook } from './Form.jsx';

// The glass card that holds every page before signing in. It floats, but holds still
// for whoever is reading or typing.
export default function Card({ tab, title, text, isWide = false, children }) {
  useTitle(tab ?? title);
  return (
    <div className={`glass w-full animate-float rounded-[36px] border border-cyan-300/35 p-5 focus-within:[animation-play-state:paused] hover:[animation-play-state:paused] sm:p-11 ${isWide ? 'max-w-3xl' : 'max-w-160'}`}>
      <div className="space-y-3 rounded-[1.75rem] border border-cyan-400/20 bg-slate-950/20 p-5">
        <p className="flex items-center justify-between gap-3 rounded-2xl border border-cyan-300/20 bg-slate-950/35 px-4 py-3 text-xs tracking-[0.3em] uppercase">
          <span className="flex items-center gap-2 text-cyan-200">
            <span className="size-2.5 rounded-full bg-emerald-400 shadow-[0_0_16px_rgb(34_197_94/0.7)]" />
            Sentinel AI
          </span>
          <span className="text-slate-400 max-sm:hidden">Secure access</span>
        </p>
        <div>
          <h1 className="text-[1.55rem] leading-tight font-semibold tracking-tight">{title}</h1>
          {text ? <p className="mt-1.5 text-slate-300">{text}</p> : null}
        </div>
      </div>
      {children ? <div className="mt-6 space-y-6"><FormLook value="glass">{children}</FormLook></div> : null}
    </div>
  );
}
