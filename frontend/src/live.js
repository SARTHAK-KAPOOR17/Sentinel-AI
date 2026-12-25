import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { getUser } from './api.js';
import { queryClient, setUser } from './queries.js';

const describeAlerts = ({ alerts }) => alerts.map(({ id, message }) => `${id} ${message}`).join();

// The live charts show as many readings as the backend sends for them.
const LIVE_READINGS = 60;
function addReading(history, { lastSeen: time, cpu, ram, disk, temperature, network, latency }) {
  if (!history || history.points.at(-1)?.time >= time) return history;
  return { ...history, points: [...history.points, { time, cpu, ram, disk, temperature, network, latency }].slice(-LIVE_READINGS) };
}

// Puts one changed server into the list. When its alerts changed, the lists of past
// alerts are loaded again too.
function updateServer(server) {
  const before = queryClient.getQueryData(['servers'])?.find(({ id }) => id === server.id);
  if (!before) return;
  queryClient.setQueryData(['servers'], (servers) => servers.map((old) => (old.id === server.id ? server : old)));
  queryClient.setQueryData(['history', server.id, 'live'], (history) => addReading(history, server));
  if (describeAlerts(before) !== describeAlerts(server)) queryClient.invalidateQueries({ queryKey: ['alerts'] });
}

// Keeps the servers up to date while a page is open. Returns whether that works.
export function useLiveUpdates() {
  const [isLive, setLive] = useState(true);

  useEffect(() => {
    const socket = io({ transports: ['websocket', 'polling'] });
    // The server closes the connection when a session ends, for example after a new
    // password. The device that changed it is still signed in, and connects again.
    const checkSession = async () => {
      const user = await getUser().catch(() => undefined);
      if (user !== undefined) setUser(user);
      if (user) socket.connect();
    };

    socket.on('connect', () => setLive(true));
    socket.on('disconnect', (reason) => {
      setLive(false);
      if (reason === 'io server disconnect') checkSession();
    });
    socket.on('connect_error', (error) => {
      setLive(false);
      if (error.message.startsWith('Sign in')) checkSession();
    });
    socket.on('servers', (servers) => queryClient.setQueryData(['servers'], servers));
    socket.on('server', updateServer);
    return () => socket.disconnect();
  }, []);

  return isLive;
}
