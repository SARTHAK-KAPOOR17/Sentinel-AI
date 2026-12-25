import { CircleCheck, CircleDashed, CirclePower, OctagonAlert, TriangleAlert } from 'lucide-react';
import { toneOf } from '../lib/words.js';

const ICONS = { Healthy: CircleCheck, Warning: TriangleAlert, Critical: OctagonAlert, Offline: CirclePower, Pending: CircleDashed };
const COLORS = { quiet: 'text-muted', warn: 'text-warn-text', bad: 'text-bad-text' };

// Every state has a shape and a word of its own, so nothing depends on the colour.
export default function Status({ server, children = server.status }) {
  const Icon = ICONS[server.status];
  return (
    <span className={`inline-flex items-center gap-1.5 ${COLORS[toneOf(server)]}`}>
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}
