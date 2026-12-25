import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

// A click on a link starts the next page at its top, as in any website. Screen
// readers then read from there too. "Back" keeps the place that the browser restores.
export default function Main({ children }) {
  const { pathname } = useLocation();
  const isBack = useNavigationType() === 'POP';
  const ref = useRef(null);
  const shown = useRef(pathname);

  useEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    ref.current.focus({ preventScroll: true });
    if (!isBack) window.scrollTo(0, 0);
  }, [pathname, isBack]);

  return <main id="content" ref={ref} tabIndex={-1} className="flex-1">{children}</main>;
}
