import { createContext, use, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { wantsLessMotion } from '../lib/motion.js';
import Button from './Button.jsx';

const STEPS = [
  { path: '/dashboard', target: 'headline', title: 'One sentence first', text: 'Sentinel says in plain words whether your servers are fine. If not, it names the server, the cause and what to do.' },
  { path: '/dashboard', target: 'hall', title: 'Every rack is a real server', text: 'The lamps are its readings, and the small marks are its limits. The hotter its colour, the higher its risk. Drag to turn the hall, or click a rack.' },
  { path: '/dashboard', target: 'why', title: 'It shows why', text: 'Each resource gets points. The one closest to trouble decides the score of the server.' },
  { path: '/dashboard', target: 'hour', title: 'The last hour', text: 'The risk of every server, minute by minute. Above the dashed line, a warning begins.' },
  { path: '/replay', target: 'timeline', title: 'Back to any moment', text: 'Play a past problem again, minute by minute, and watch it build up. These are the saved readings of the real servers.' },
  { path: '/parameters', target: 'readings', title: 'What is usual here', text: 'The same value can be normal for one server and strange for another. The shaded strip is where this server was most of last week.' },
  { path: '/decisions', target: 'decision', title: 'From reading to decision', text: 'Is there a problem, what causes it, and what would each fix change? Every step is open to check.' },
  { path: '/lab', target: 'practice', title: 'Practise a failure', text: 'Play a memory leak or a stuck process, and watch the rack react. You can also break a server on the live page. It is made up, and no real server is touched.' },
  { path: '/how', target: 'pipeline', title: 'How it works', text: 'From the program on each machine to this page, with the real numbers of this moment.' }
];

const TourContext = createContext({ start: () => {} });
export const useTour = () => use(TourContext);

// The servers of these pages have addresses of their own.
const isOn = (pathname, path) => pathname === path || (path === '/dashboard' && pathname.startsWith('/servers/') && pathname !== '/servers/new');

function Guide({ onClose }) {
  const [index, setIndex] = useState(0);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { path, target, title, text } = STEPS[index];
  const isLast = index === STEPS.length - 1;
  const isHere = isOn(pathname, path);

  useEffect(() => { navigate(path); }, [path, navigate]);

  // A page that was just opened may still be loading.
  useEffect(() => {
    if (!isHere) return undefined;
    let found;
    const search = setInterval(() => {
      found = document.querySelector(`[data-tour="${target}"]`);
      if (!found) return;
      clearInterval(search);
      found.classList.add('tour-target');
      found.scrollIntoView({ block: found.offsetHeight > window.innerHeight * 0.6 ? 'start' : 'center', behavior: wantsLessMotion() ? 'auto' : 'smooth' });
    }, 80);
    return () => {
      clearInterval(search);
      found?.classList.remove('tour-target');
    };
  }, [isHere, target]);

  useEffect(() => {
    const onKey = ({ key, target: field }) => {
      if (field.matches('input, select, textarea, [role=slider]')) return;
      if (key === 'Escape') onClose();
      if (key === 'ArrowRight') setIndex((now) => Math.min(STEPS.length - 1, now + 1));
      if (key === 'ArrowLeft') setIndex((now) => Math.max(0, now - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <aside aria-label="Walkthrough" className="fixed inset-x-0 bottom-0 z-30 border-t-4 border-accent bg-wash px-4 py-4 sm:px-6">
      <div className="mx-auto flex max-w-[97rem] flex-wrap items-center justify-between gap-x-10 gap-y-3">
        <div aria-live="polite" className="min-w-0 flex-1 basis-100">
          <h2 className="text-xl font-bold">{title}</h2>
          <p>{text}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-muted">{index + 1} of {STEPS.length}</span>
          {index ? <Button look="panel" onClick={() => setIndex(index - 1)}>Back</Button> : null}
          <Button look="primary" onClick={() => (isLast ? onClose() : setIndex(index + 1))}>{isLast ? 'Finish' : 'Next'}</Button>
          {isLast ? null : <Button look="panel" onClick={onClose}>Close</Button>}
        </div>
      </div>
    </aside>
  );
}

// A walkthrough over several pages, for whoever sees Sentinel for the first time.
export default function Tour({ children }) {
  const [isOpen, setOpen] = useState(false);
  const value = useMemo(() => ({ start: () => setOpen(true) }), []);
  return (
    <TourContext value={value}>
      {children}
      {isOpen ? <><div className="h-44" /><Guide onClose={() => setOpen(false)} /></> : null}
    </TourContext>
  );
}
