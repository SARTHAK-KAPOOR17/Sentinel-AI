import { useEffect } from 'react';

const BANDS = { quiet: '', warn: 'bg-warn-band text-on-warn', bad: 'bg-bad-band text-on-bad' };

// Every page starts with the one sentence that matters most. When a server needs
// attention, the band behind it lights up.
export default function Page({ tab, tone = 'quiet', title, text, actions, children }) {
  const name = tab ?? title;
  useEffect(() => {
    document.title = `${name} | Sentinel AI`;
  }, [name]);

  return (
    <>
      <div className={BANDS[tone]}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-x-8 gap-y-5 px-4 py-8 sm:px-6 sm:py-10">
          <div className="max-w-2xl min-w-0">
            <h1 className="text-3xl wrap-anywhere sm:text-4xl">{title}</h1>
            {text ? <div className="mt-2 text-lg">{text}</div> : null}
          </div>
          {actions ? <div className="flex flex-wrap gap-3 print:hidden">{actions}</div> : null}
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">{children}</div>
    </>
  );
}
