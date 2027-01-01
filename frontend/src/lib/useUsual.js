import { useMemo } from 'react';
import { useHistory } from '../queries.js';
import { RULES } from './score.js';
import { usualRange } from './usual.js';

// The last week of a server, and where each of its readings was most of the time.
export default function useUsual(server) {
  const { data, isPlaceholderData } = useHistory(server.id, '7d');
  // While another server loads, this is still the week of the last one.
  const week = isPlaceholderData ? null : data;
  const usual = useMemo(() => (week ? Object.fromEntries(Object.keys(RULES).map((key) => [key, usualRange(week.points, key)])) : {}), [week]);
  return { week, usual };
}
