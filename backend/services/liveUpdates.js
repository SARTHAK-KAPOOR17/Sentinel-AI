import { Server } from 'socket.io';
import { isSameSite } from '../middleware/sameSite.js';
import { publish, subscribe } from './cache.js';
import { logger } from './logger.js';
import { liveConnections } from './metrics.js';
import { getServer, getServers } from './monitoringService.js';
import { findSessionUser } from './sessionService.js';

const CHANGES = 'changes';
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
    sendChange({ userId });
  });
  await subscribe(CHANGES, (message) => sendChange(JSON.parse(message)));
  await subscribe(SIGN_OUTS, (userId) => closePages(Number(userId)));
}

export async function stopLiveUpdates() {
  await io?.close();
  io = null;
}

// Tells a user's open pages that one server changed or, without a server, that the
// whole list did. The pages can be open on another backend than the one that
// received the change, so all of them are told. If that fails, at least this one acts.
export async function announceChange(userId, serverId) {
  const change = { userId, serverId };
  if (!(await publish(CHANGES, JSON.stringify(change)))) await sendChange(change);
}

// After a password change, for example, no page may stay open anywhere.
export async function announceSignOut(userId) {
  if (!(await publish(SIGN_OUTS, String(userId)))) closePages(userId);
}

const closePages = (userId) => io?.in(roomFor(userId)).disconnectSockets(true);

// Sends the current state to those of the user's pages that are open here.
async function sendChange({ userId, serverId }) {
  const room = roomFor(userId);
  if (!io?.sockets.adapter.rooms.has(room)) return;
  try {
    if (!serverId) return void io.to(room).emit('servers', await getServers(userId));
    const server = await getServer(userId, serverId);
    if (server) io.to(room).emit('server', server);
  } catch (error) {
    logger.error({ err: error, userId }, 'Unable to send a live update');
  }
}

// A server going silent sends nothing, so offline status needs a regular check.
export async function refreshOpenPages() {
  const userIds = new Set([...(io?.sockets.sockets.values() ?? [])].map((socket) => socket.data.userId));
  await Promise.all([...userIds].map((userId) => sendChange({ userId })));
}
