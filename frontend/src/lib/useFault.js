import { useEffect, useMemo, useState } from 'react';
import { breakServer, LENGTH } from './practice.js';

// Milliseconds for one minute of a made-up failure.
const MINUTE = 420;

// Plays a failure, or the effect of a fix, on a copy of the chosen server. Nothing is
// sent anywhere: the real server and its saved readings stay as they are.
export default function useFault(server) {
  const [state, setState] = useState(null);
  const fault = state?.serverId === server?.id && server?.risk !== null ? state : null;
  const isPlaying = Boolean(fault?.key && !fault.fix && fault.minute < LENGTH);
  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = setInterval(() => setState((now) => now && { ...now, minute: Math.min(LENGTH, now.minute + 1) }), MINUTE);
    return () => clearInterval(timer);
  }, [isPlaying]);
  const shown = useMemo(() => (fault ? breakServer(server, fault) : server), [server, fault]);
  return {
    fault,
    shown,
    start: (key) => setState({ serverId: server.id, key, minute: 0, fix: null }),
    tryFix: (fix) => setState({ serverId: server.id, key: fault?.key ?? null, minute: fault?.minute ?? 0, fix }),
    stop: () => setState(null)
  };
}
