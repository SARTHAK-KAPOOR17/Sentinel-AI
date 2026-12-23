import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import session from 'express-session';
import passport from 'passport';
import { createServer } from 'http';
import { Server } from 'socket.io';
import './config/passport.js';
import authRoutes from './routes/authRoutes.js';
import { closeDatabase, initializeDatabase } from './config/db.js';
import { verifySocketToken } from './middleware/auth.js';
import { authenticate } from './middleware/authMiddleware.js';
import { deleteReadingsOlderThan } from './models/serverModel.js';
import { createDashboardRouter, createIngestRouter } from './routes/monitoringRoutes.js';
import { getDemoUser, isDemoEnabled, readOnlyForDemo } from './services/demoService.js';
import { getDashboard } from './services/monitoringService.js';

dotenv.config({ quiet: true });

const app = express();
const port = Number(process.env.PORT || 5001);
const frontendOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
const allowedFrontendOrigins = Array.from(
  new Set([
    frontendOrigin,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:5174',
    'http://127.0.0.1:5174',
    'http://localhost:5175',
    'http://127.0.0.1:5175',
    'http://localhost:5176',
    'http://127.0.0.1:5176'
  ])
).filter(Boolean);

function isAllowedOrigin(origin) {
  if (!origin) {
    return true;
  }

  return allowedFrontendOrigins.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1):517\d+$/.test(origin);
}

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true
  }
});

app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) {
      callback(null, true);
      return;
    }

    callback(new Error(`Origin ${origin} is not allowed by CORS`));
  },
  credentials: true
}));
app.use(cookieParser());
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'sentinel_session_secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax'
    }
  })
);
app.use(passport.initialize());
app.use(passport.session());
app.use(express.json());
app.use('/auth', authRoutes);
app.use('/api', authenticate, readOnlyForDemo);

app.get('/health', (_req, res) => {
  res.json({ success: true, service: 'sentinel-ai-api' });
});

app.use('/ingest', createIngestRouter(emitDashboard));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()) });
});

app.get('/api/me', (req, res) => {
  res.json({ success: true, user: req.user });
});

app.use('/api', createDashboardRouter(emitDashboard));

app.use((err, _req, res, _next) => {
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ success: false, message: err.message });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: 'Internal server error' });
});

const roomFor = (userId) => `user:${userId}`;

// Sends a user's current state to that user's open dashboards only.
async function emitDashboard(userId) {
  const room = roomFor(userId);
  if (!io.sockets.adapter.rooms.has(room)) return;
  try {
    io.to(room).emit('telemetryUpdate', await getDashboard(userId));
  } catch (error) {
    console.error('Unable to send live update:', error.message);
  }
}

io.use(verifySocketToken);

io.on('connection', (socket) => {
  const userId = Number(socket.user.sub);
  socket.join(roomFor(userId));
  emitDashboard(userId);
});

await initializeDatabase();
if (isDemoEnabled()) {
  await getDemoUser();
}

// A server going silent sends nothing, so offline status needs a timer.
setInterval(() => {
  const userIds = new Set([...io.sockets.sockets.values()].map((socket) => Number(socket.user.sub)));
  userIds.forEach(emitDashboard);
}, 10 * 1000);

const retentionDays = Number(process.env.TELEMETRY_RETENTION_DAYS || 30);
async function removeOldReadings() {
  try {
    await deleteReadingsOlderThan(retentionDays);
  } catch (error) {
    console.error('Unable to delete old telemetry:', error.message);
  }
}
await removeOldReadings();
setInterval(removeOldReadings, 60 * 60 * 1000);

httpServer.on('error', async (err) => {
  console.error(err.code === 'EADDRINUSE' ? `Port ${port} is already in use. Stop the other process first.` : err);
  await closeDatabase();
  process.exit(1);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await closeDatabase();
    process.exit(0);
  });
}

httpServer.listen(port, () => {
  console.log(`Sentinel AI API running on http://localhost:${port}`);
});
