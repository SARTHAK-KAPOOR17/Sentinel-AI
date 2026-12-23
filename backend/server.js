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

dotenv.config();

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
app.use('/api', authenticate);

app.get('/health', (_req, res) => {
  res.json({ success: true, service: 'sentinel-ai-api' });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()) });
});

app.get('/api/me', (req, res) => {
  res.json({ success: true, user: req.user });
});

app.use((err, _req, res, _next) => {
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ success: false, message: err.message });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: 'Internal server error' });
});

io.use(verifySocketToken);

await initializeDatabase();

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
