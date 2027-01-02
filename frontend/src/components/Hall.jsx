import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { wantsLessMotion } from '../lib/motion.js';

const TOOLS = [
  { name: 'Turn left', sign: '←', use: (hall) => hall.turn(-0.3) },
  { name: 'Turn right', sign: '→', use: (hall) => hall.turn(0.3) },
  { name: 'Closer', sign: '+', use: (hall) => hall.zoom(0.85) },
  { name: 'Further away', sign: '−', use: (hall) => hall.zoom(1.18) },
  { name: 'First view', sign: '⟲', use: (hall) => hall.reset() }
];

// The servers as a 3D model. It only draws what the page says in words too, so screen
// readers skip it. "view" is where the camera stands.
export default function Hall({ racks, selectedId = null, onSelect, view, hasBackdrop = false, tools = '', className = '' }) {
  const host = useRef(null);
  const hall = useRef(null);
  const [hasFailed, setFailed] = useState(false);
  const canPick = Boolean(onSelect);
  const pick = useEffectEvent((id) => onSelect?.(id));
  const show = useEffectEvent((made) => {
    made.setView(view);
    made.setRacks(racks, selectedId);
  });

  useEffect(() => {
    let isGone = false;
    // three.js is large, so it arrives after everything else on the page.
    import('../scenes/hall.js')
      .then(({ createHall }) => {
        if (isGone) return;
        hall.current = createHall(host.current, { isStill: wantsLessMotion(), onPick: canPick ? pick : undefined, hasBackdrop });
        if (!hall.current) return setFailed(true);
        show(hall.current);
      })
      .catch(() => !isGone && setFailed(true));
    return () => {
      isGone = true;
      hall.current?.dispose();
      hall.current = null;
    };
  }, [canPick, hasBackdrop]);

  useEffect(() => hall.current?.setRacks(racks, selectedId), [racks, selectedId]);
  useEffect(() => hall.current?.setView(view), [view]);

  return (
    <div className={`dark overflow-hidden bg-page ${className}`}>
      <div ref={host} className="absolute inset-0" aria-hidden="true" />
      {hasFailed ? <p className="absolute inset-x-4 top-1/2 text-center text-muted">This browser cannot draw the 3D view. Everything else works as usual.</p> : null}
      {tools && !hasFailed ? (
        <div role="group" aria-label="3D view" className={`absolute flex gap-1 ${tools}`}>
          {TOOLS.map(({ name, sign, use }) => (
            <button key={name} type="button" aria-label={name} title={name} onClick={() => hall.current && use(hall.current)} className="grid size-9 place-items-center rounded-md border border-line bg-glass text-lg leading-none hover:bg-wash">
              <span aria-hidden="true">{sign}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
