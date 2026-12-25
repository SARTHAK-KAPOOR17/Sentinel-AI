import { useMemo } from 'react';
import { createCircuits } from '../scenes/circuits.js';
import Scene from './Scene.jsx';

// What moves behind the pages before signing in. Everything that stands still is
// left to the style sheet, so that the drawing has less to do.
export default function Background() {
  const draw = useMemo(() => createCircuits(), []);
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-night" aria-hidden="true">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,rgb(8_145_178/0.2),transparent_30%),radial-gradient(circle_at_18%_38%,rgb(14_165_233/0.14),transparent_34%),radial-gradient(circle_at_84%_30%,rgb(99_102_241/0.16),transparent_34%),linear-gradient(135deg,#02040a,#06101f_42%,#02040b)]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgb(125_211_252/0.05)_1px,transparent_1px),linear-gradient(90deg,rgb(125_211_252/0.045)_1px,transparent_1px)] mask-[radial-gradient(ellipse_at_center,black_40%,transparent_75%)] bg-size-[84px_84px]" />
      <div className="radar absolute -bottom-80 -left-56 size-[max(38rem,min(62vw,46rem))] animate-turn rounded-full opacity-40" />
      {/* A sharper picture takes four times as long to draw, and dust looks the same. */}
      <Scene draw={draw} sharpness={1} className="absolute inset-0" />
      <div className="absolute inset-0 bg-[radial-gradient(circle,transparent_40%,rgb(0_0_0/0.55))]" />
    </div>
  );
}
