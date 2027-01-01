import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

// Choosing another server changes the address, but it is still the dashboard. The
// same goes for the two sides of the sign-in card.
function pageOf(pathname) {
  if (pathname === '/sign-up') return '/login';
  return pathname.startsWith('/servers/') && pathname !== '/servers/new' ? '/dashboard' : pathname;
}

// A click on a link starts the next page at its top, as in any website. Screen
// readers then read from there too. "Back" keeps the place that the browser restores.
export default function Main({ className, children }) {
  const page = pageOf(useLocation().pathname);
  const isBack = useNavigationType() === 'POP';
  const ref = useRef(null);
  const shown = useRef(page);

  useEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    ref.current.focus({ preventScroll: true });
    if (!isBack) window.scrollTo(0, 0);
  }, [page, isBack]);

  return <main id="content" ref={ref} tabIndex={-1} className={className}>{children}</main>;
}
