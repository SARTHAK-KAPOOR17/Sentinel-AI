import { Server } from 'socket.io';
import { isSameSite } from '../middleware/sameSite.js';
import { publish, subscribe } from './cache.js';
import { logger } from './logger.js';
import { liveConnections } from './metrics.js';
import { getDashboard } from './monitoringService.js';
import { findSessionUser } from './sessionService.js';

const CHANGES = 'dashboard-changes';
const SIGN_OUTS = 'sign-outs';
const roomFor = (userId) => `user:${userId}`;
let io = null;

export async function startLiveUpdates(httpServer) {
  io = new Server(httpServer, {
    // Browsers let any website open a WebSocket, so other sites are refused here.
    allowRequest: (req, callback) => callback(null, isSameSite(req))
  });
  io.use(async (socket, next) => {
    const user = await findSessionUser(socket.handshake).catch(() => null);
    socket.data.userId = user?.id;
    next(user ? undefined : new Error('Sign in to continue.'));
  });
  io.on('connection', (socket) => {
    const { userId } = socket.data;
    socket.join(roomFor(userId));
    liveConnections.inc();
    socket.on('disconnect', () => liveConnections.dec());
    sendDashboard(userId);
  });
  await subscribe(CHANGES, (userId) => sendDashboard(Number(userId)));
  await subscribe(SIGN_OUTS, (userId) => closeDashboards(Number(userId)));
}

export async function stopLiveUpdates() {
  await io?.close();
  io = null;
}

// A user's dashboard can be open on another backend than the one that received
// the change, so all of them are told. If that fails, at least this one acts.
export async function announceChange(userId) {
  if (!(await publish(CHANGES, String(userId)))) await sendDashboard(userId);
}

// After a password change, for example, no dashboard may stay open anywhere.
export async function announceSignOut(userId) {
  if (!(await publish(SIGN_OUTS, String(userId)))) closeDashboards(userId);
}

const closeDashboards = (userId) => io?.in(roomFor(userId)).disconnectSockets(true);

// Sends a user's current state to that user's dashboards that are open here.
async function sendDashboard(userId) {
  const room = roomFor(userId);
  if (!io?.sockets.adapter.rooms.has(room)) return;
  try {
    io.to(room).emit('telemetryUpdate', await getDashboard(userId));
  } catch (error) {
    logger.error({ err: error, userId }, 'Unable to send a live update');
  }
}

// A server going silent sends nothing, so offline status needs a regular check.
export async function refreshOpenDashboards() {
  const userIds = new Set([...(io?.sockets.sockets.values() ?? [])].map((socket) => socket.data.userId));
  await Promise.all([...userIds].map(sendDashboard));
}
