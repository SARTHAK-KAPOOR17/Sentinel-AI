import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { byUrgency } from './words.js';

// The server that a page is about. It is part of the address, so that a link shows the
// same. Without one it is the most urgent, and it stays, even if another one gets more
// urgent, so that the page does not change under the reader's eyes.
export default function useChosen(servers) {
  const [params, setParams] = useSearchParams();
  const [first] = useState(() => servers.toSorted(byUrgency)[0]?.id);
  const id = params.get('server') ?? first;
  const choose = (next) => {
    const changed = new URLSearchParams(params);
    changed.set('server', next);
    setParams(changed, { replace: true });
  };
  return [servers.find((server) => server.id === id) ?? servers[0], choose];
}
