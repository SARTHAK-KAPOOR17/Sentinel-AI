import { useEffect, useMemo, useState } from 'react';
import { toRack } from '../lib/rack.js';
import { toneOf } from '../lib/words.js';
import Hall from './Hall.jsx';

// More racks would be too small to read. The list beside them has every server.
export const MOST_RACKS = 6;
export const glass = 'rounded-[10px] bg-glass';
const WIDE = '(min-width: 80rem)';
const PHONE = '(max-width: 27rem)';
const VIEWS = {
  wide: { pos: [0, 2.05, 8.7], look: [0, 1.24, 0], x: -0.035, y: -0.03 },
  // Higher up, for a bar that takes more room.
  raised: { pos: [0, 2.05, 10.4], look: [0, 1.24, 0], x: -0.035, y: -0.11 },
  // Further away and lower, so that the headline has room above the racks.
  medium: { pos: [0, 1.9, 9.6], look: [0, 1.3, 0], y: 0.1 },
  narrow: { pos: [0, 1.8, 7.4], look: [0, 1.3, 0], y: 0.07 }
};
// The edges of the hall glow while the chosen server is in trouble.
const MOODS = { quiet: '', warn: 'shadow-[inset_0_0_11rem_rgb(173_46_71/0.4)]', bad: 'shadow-[inset_0_0_12rem_rgb(214_120_38/0.42)]' };

function useMatches(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

// The chosen server in numbers: what each resource adds to its score.
export function Why({ factors }) {
  return (
    <>
      <h3 className="font-semibold">Why</h3>
      <ul className="mt-1.5">
        {factors.map(({ key, label, score }) => (
          <li key={key} className="grid grid-cols-[1fr_7.5rem_5.5rem] items-center py-1">
            <span>{label}</span>
            <span className="border-l border-edge" aria-hidden="true"><span className="block h-3 origin-left rounded-r-[3px] bg-heat transition-transform duration-700" style={{ transform: `scaleX(${Math.max(2, score) / 100})` }} /></span>
            <span className="text-right text-[0.9375rem] text-muted">{score} points</span>
          </li>
        ))}
      </ul>
    </>
  );
}

// Servers as a 3D model that fills the window, with their list on its left, the chosen
// one on its right, and a bar below, which comes first on a phone if it is large. "servers" are those to draw, of which "shown" is the
// chosen one.
export default function Stage({ servers, shown, onSelect, title, text, list, side, bar, hasLargeBar = false }) {
  const isWide = useMatches(WIDE);
  const isPhone = useMatches(PHONE);
  const view = isPhone ? 'narrow' : !isWide ? 'medium' : hasLargeBar ? 'raised' : 'wide';
  // In a fixed order, so that racks do not change places while someone looks at them.
  const racks = useMemo(() => servers.toSorted((a, b) => a.name.localeCompare(b.name)).map(toRack), [servers]);
  return (
    <div className="dark relative isolate bg-page text-ink">
      <div data-tour="hall" className="relative h-[34rem] max-sm:h-[30rem] xl:absolute xl:inset-0 xl:h-full">
        <Hall racks={racks} selectedId={shown.id} onSelect={onSelect} view={VIEWS[view]} tools="right-4 bottom-4 xl:right-7 xl:bottom-5" className="absolute inset-0" />
        <div className={`pointer-events-none absolute inset-0 transition-shadow duration-1000 ${MOODS[toneOf(shown)]}`} />
      </div>
      <div className="relative grid gap-4 max-xl:px-4 max-xl:pb-4 max-sm:-mt-4 xl:pointer-events-none xl:min-h-[max(38rem,calc(100svh-4.1rem))] xl:grid-cols-[17.5rem_1fr_25rem] xl:grid-rows-[auto_1fr_auto] xl:px-7 xl:py-5 xl:*:pointer-events-auto">
        <header data-tour="headline" className="z-10 min-w-0 max-xl:absolute max-xl:inset-x-4 max-xl:bottom-full max-xl:mb-[24rem] max-sm:mb-[20rem] max-[27rem]:mb-[19rem] xl:col-span-2 xl:w-fit">
          <h1 className={`wide max-w-[24ch] leading-[1.02] font-extrabold wrap-anywhere ${title.length > 40 ? 'text-2xl' : 'text-[clamp(1.75rem,2.7vw,2.75rem)]'}`}>{title}</h1>
          {text ? <p className="mt-2 max-w-[38rem] text-[#d9d2f3] max-sm:line-clamp-3">{text}</p> : null}
        </header>
        <div className="z-10 min-w-0 xl:col-start-3 xl:row-span-3 xl:row-start-1">{side}</div>
        <div className="z-10 min-w-0 xl:col-start-1 xl:row-start-2 xl:self-end">{list}</div>
        <div className={`z-10 min-w-0 xl:col-span-2 xl:row-start-3 xl:flex xl:flex-wrap xl:items-end xl:gap-3 ${hasLargeBar ? 'max-xl:order-first' : ''}`}>{bar}</div>
      </div>
    </div>
  );
}
