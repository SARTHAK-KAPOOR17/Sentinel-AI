import { useId, useState } from 'react';
import * as api from '../api.js';
import Button from '../components/Button.jsx';
import { FormError } from '../components/Form.jsx';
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
    <section aria-labelledby={titleId} className="mt-14 border-y border-line py-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 id={titleId} className="text-xl font-semibold">What if it had more to do?</h3>
          <p className="text-muted">Only a calculation. The server and its saved data stay as they are.</p>
        </div>
        <Button look="panel" className="w-full sm:w-40" onClick={() => test.mutate()} isBusy={test.isPending}>Calculate</Button>
      </div>
      <div className="mt-6 grid gap-8 md:grid-cols-3">
        {LOADS.map(([key, label]) => {
          // The score uses the average of the last minute, so this does too.
          const { reading } = server.factors.find((factor) => factor.key === key);
          const total = `+${extra[key]}% (total ${formatValue(Math.min(100, reading + extra[key]), 'percent')})`;
          return (
            <label key={key} className="grid gap-1.5">
              {label}
              <input type="range" min="0" max={MOST} value={extra[key]} aria-valuetext={total} onChange={(event) => change(key, event.target.value)} className="h-6 w-full" />
              <strong aria-hidden="true">{total}</strong>
            </label>
          );
        })}
        <div role="status" className={`grid content-center gap-1.5 ${test.data ? '' : 'text-muted'}`}>
          {test.data ? (
            <>
              <p className="flex flex-wrap items-center justify-between gap-2 text-xl font-bold">Risk {test.data.risk} of 100 <Pill state={test.data.status} /></p>
              <p className="text-muted">{test.data.cause}.</p>
            </>
          ) : 'Move the sliders, then calculate.'}
        </div>
      </div>
      {test.error ? <div className="mt-4"><FormError error={test.error} /></div> : null}
    </section>
  );
}
