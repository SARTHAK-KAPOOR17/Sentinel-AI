import { useLayoutEffect, useRef } from 'react';
import { wantsLessMotion } from '../lib/motion.js';

const TAKES = 700;

// A number that runs to its new value instead of jumping there. It writes the text
// itself, so that React does not work through the page for each picture.
export default function Glide({ value, format }) {
  const ref = useRef(null);
  const shown = useRef(0);

  useLayoutEffect(() => {
    if (!Number.isFinite(value) || wantsLessMotion()) return undefined;
    const from = shown.current;
    const start = performance.now();
    let request;
    const step = (now) => {
      const rest = 1 - Math.min(1, Math.max(0, now - start) / TAKES);
      shown.current = value - (value - from) * rest ** 3;
      ref.current.textContent = format(shown.current);
      if (rest) request = requestAnimationFrame(step);
    };
    step(start);
    return () => cancelAnimationFrame(request);
  }, [value, format]);

  return <span ref={ref}>{format(value)}</span>;
}
