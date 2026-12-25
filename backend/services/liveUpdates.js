import { Server } from 'socket.io';
import { isSameSite } from '../middleware/sameSite.js';
import { verifySocketToken } from '../middleware/auth.js';
import { logger } from './logger.js';
import { liveConnections } from './metrics.js';
import { getDashboard } from './monitoringService.js';

const roomFor = (userId) => `user:${userId}`;
let io = null;

export function startLiveUpdates(httpServer) {
  io = new Server(httpServer, {
    // Browsers let any website open a WebSocket, so other sites are refused here.
    allowRequest: (req, callback) => callback(null, isSameSite(req))
  });
  io.use(verifySocketToken);
  io.on('connection', (socket) => {
    const userId = Number(socket.user.sub);
    socket.join(roomFor(userId));
    liveConnections.inc();
    socket.on('disconnect', () => liveConnections.dec());
    sendDashboard(userId);
  });
}

export async function stopLiveUpdates() {
  await io?.close();
  io = null;
}

// Sends a user's current state to that user's open dashboards only.
export async function sendDashboard(userId) {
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
  const userIds = new Set([...(io?.sockets.sockets.values() ?? [])].map((socket) => Number(socket.user.sub)));
  await Promise.all([...userIds].map(sendDashboard));
}
