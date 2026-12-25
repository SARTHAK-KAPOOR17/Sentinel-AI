import { useId, useState } from 'react';
import * as api from '../api.js';
import Button from '../components/Button.jsx';
import { FormError } from '../components/Form.jsx';
import { boxClass } from '../components/Panel.jsx';
import Pill from '../components/Pill.jsx';
import { formatValue } from '../lib/format.js';
import { useAction } from '../queries.js';

const MOST = 60;
const LOADS = [['cpu', 'Extra CPU'], ['ram', 'Extra memory']];

// Asks the backend how it would judge the server with more to do. It uses the same
// rules and limits as the score above.
export default function WhatIf({ server }) {
  const titleId = useId();
  const [extra, setExtra] = useState({ cpu: 0, ram: 0 });
  const test = useAction(() => api.getWhatIf(server.id, extra));

  const change = (key, value) => {
    setExtra({ ...extra, [key]: Number(value) });
    test.reset();
  };

  return (
    <section aria-labelledby={titleId} className="mt-4 rounded-lg border border-sky-400/20 bg-linear-135 from-sky-500/14 to-indigo-500/10 p-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-muted">What-if test</p>
          <h3 id={titleId} className="font-bold">How would extra load change the risk score?</h3>
          <p className="text-slate-300">This does not affect the server or its saved data.</p>
        </div>
        <Button look="panel" className="w-full sm:w-40" onClick={() => test.mutate()} isBusy={test.isPending}>Calculate</Button>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {LOADS.map(([key, label]) => {
          // The score uses the average of the last minute, so this does too.
          const { reading } = server.factors.find((factor) => factor.key === key);
          const total = `+${extra[key]}% (total ${formatValue(Math.min(100, reading + extra[key]), 'percent')})`;
          return (
            <label key={key} className={`grid gap-1.5 px-4 py-3 ${boxClass}`}>
              {label}
              <input type="range" min="0" max={MOST} value={extra[key]} aria-valuetext={total} onChange={(event) => change(key, event.target.value)} className="h-6 w-full accent-cyan-400" />
              <strong className="tabular-nums" aria-hidden="true">{total}</strong>
            </label>
          );
        })}
        <div role="status" className={`grid content-center gap-1.5 px-4 py-3 ${boxClass} ${test.data ? 'border-cyan-300/40' : 'text-muted'}`}>
          {test.data ? (
            <>
              <p className="flex flex-wrap items-center justify-between gap-2 text-xl font-bold">Risk {test.data.risk} of 100 <Pill state={test.data.status} /></p>
              <p className="text-slate-300">{test.data.cause}.</p>
            </>
          ) : 'Move the sliders, then calculate.'}
        </div>
      </div>
      {test.error ? <div className="mt-4"><FormError error={test.error} /></div> : null}
    </section>
  );
}
