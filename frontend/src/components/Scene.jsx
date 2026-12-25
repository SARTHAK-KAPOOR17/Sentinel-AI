import { useEffect, useRef } from 'react';
import { wantsLessMotion } from '../lib/motion.js';

const FRAME = 1000 / 30;
// The moment that is shown to people who want less motion, in seconds.
const STILL = 9;
// So many late pictures in a row mean that the computer is too slow for this.
const TOO_MANY = 40;

// An animated drawing. The whole of it is one picture, drawn 30 times per second, and
// only while it can be seen. A page with a moving element for every star was slow.
export default function Scene({ draw, sharpness = 2, className }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas.getContext('2d');
    let size;
    let request = 0;
    let last = 0;
    let late = 0;

    const paint = (seconds) => {
      context.setTransform(size.ratio, 0, 0, size.ratio, 0, 0);
      context.clearRect(0, 0, size.width, size.height);
      draw(context, { ...size, seconds });
      context.globalAlpha = 1;
    };
    const loop = (now) => {
      request = requestAnimationFrame(loop);
      const passed = now - last;
      // A little less than a frame, because screens do not keep the time exactly. The
      // browser may also say that the drawing is visible before it says how large it is.
      if (!size || passed < FRAME - 4) return;
      last = now;
      late = passed > 3 * FRAME ? late + 1 : 0;
      paint(now / 1000);
      if (late > TOO_MANY) cancelAnimationFrame(request);
    };

    const resizing = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      const ratio = Math.min(window.devicePixelRatio, sharpness);
      size = { width, height, ratio };
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      paint(wantsLessMotion() ? STILL : performance.now() / 1000);
    });
    const watching = new IntersectionObserver(([{ isIntersecting }]) => {
      cancelAnimationFrame(request);
      if (isIntersecting && !wantsLessMotion()) request = requestAnimationFrame(loop);
    });
    resizing.observe(canvas);
    watching.observe(canvas);
    return () => {
      cancelAnimationFrame(request);
      resizing.disconnect();
      watching.disconnect();
    };
  }, [draw, sharpness]);

  return <canvas ref={ref} className={`size-full ${className ?? ''}`} aria-hidden="true" />;
}
