import { useSyncExternalStore } from 'react';

// The current time, for texts such as "28 minutes ago". All of them change together,
// every ten seconds.
const PERIOD = 10_000;
let now = Date.now();
const listeners = new Set();
let timer;

function subscribe(listener) {
  listeners.add(listener);
  timer ??= setInterval(() => {
    now = Date.now();
    listeners.forEach((notify) => notify());
  }, PERIOD);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    clearInterval(timer);
    timer = undefined;
  };
}

export const useNow = () => useSyncExternalStore(subscribe, () => now);
