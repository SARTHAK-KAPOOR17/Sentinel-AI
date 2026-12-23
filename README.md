# Sentinel AI - Predictive Reliability Intelligence

Sentinel AI is a full-stack infrastructure health console for monitoring server telemetry, predicting failure risk, surfacing urgent alerts, and turning ML signals into operator-ready remediation steps. It combines a React command-center UI, an Express/Socket.IO backend, JWT-secured authentication, optional PostgreSQL-backed users, and offline Python ML tooling for dataset generation and model training.

The default runtime is intentionally simple: the dashboard runs from Vite on port `5173`, and the Node backend handles REST, authentication, realtime telemetry, and built-in prediction on port `5001`.

## Table Of Contents

- [Project Overview](#project-overview)
- [Core Features](#core-features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Environment Variables](#environment-variables)
- [Authentication](#authentication)
- [Running The App](#running-the-app)
- [API Reference](#api-reference)
- [Realtime Telemetry](#realtime-telemetry)
- [Machine Learning Workflow](#machine-learning-workflow)
- [Frontend Experience](#frontend-experience)
- [Backend Behavior](#backend-behavior)
- [Folder Structure](#folder-structure)
- [Useful Commands](#useful-commands)
- [Troubleshooting](#troubleshooting)
- [Production Notes](#production-notes)

## Project Overview

Sentinel AI models a small fleet of infrastructure assets and continuously refreshes their operational state. Each server includes CPU, RAM, disk, temperature, latency, throughput, error rate, response time, active process count, uptime, history, health score, failure probability, root-cause explanation, recommendation, and incident timeline data.

The dashboard is protected behind sign-in. Users can create an email/password account, sign in with JWT credentials, or configure Google/GitHub OAuth. After sign-in, the frontend loads the dashboard snapshot over REST and subscribes to live Socket.IO updates.

The backend currently uses a built-in JavaScript prediction model at runtime. Python ML files remain available for offline dataset generation, preprocessing, model training, model evaluation, and an optional FastAPI prediction service, but the React dashboard does not require the Python service to be running.

## Core Features

- Secure login, signup, logout, and profile refresh.
- Optional Google and GitHub OAuth via Passport.
- JWT auth stored in an HTTP-only cookie and mirrored to frontend local storage for authenticated requests.
- Protected REST API under `/api/*`.
- Authenticated Socket.IO telemetry stream.
- Live server fleet summary with healthy, warning, and critical counts.
- Failure-risk prediction from infrastructure metrics.
- Health score, root cause, confidence, downtime estimate, and remediation recommendation.
- Scenario lab for testing CPU, RAM, and error-burst changes.
- Server search and active asset detail view.
- Resource, network, risk, capacity, and fleet comparison charts.
- AI threat radar, live command feed, global telemetry mesh, digital twin card, and floating AI core visuals.
- Urgent alert and automation queue panels.
- Incident report stream generator.
- PDF server reliability report download.
- Offline synthetic telemetry dataset generation.
- Offline model training and evaluation with scikit-learn/XGBoost tooling.
- Optional PostgreSQL user persistence with automatic in-memory fallback for local development.

## Architecture

```text
Browser
  React + Vite frontend
  AuthContext + protected routes
  REST fetches + Socket.IO client
        |
        | http://localhost:5001
        v
Node backend
  Express REST API
  Socket.IO realtime telemetry
  Passport OAuth
  JWT middleware
  Built-in JS prediction model
        |
        | optional
        v
PostgreSQL
  users table for credential and OAuth identities

Offline ML tooling
  Python dataset generation
  preprocessing
  model training
  model evaluation
  optional FastAPI service on port 8000
```

Runtime ports:

| Service | Default URL | Notes |
| --- | --- | --- |
| Frontend | `http://localhost:5173` | Vite dev server, strict port |
| Backend | `http://localhost:5001` | Express REST + Socket.IO |
| Optional ML API | `http://localhost:8000` | FastAPI service, not required by dashboard |
| PostgreSQL | `localhost:5432` | Optional for local development |

## Tech Stack

Frontend:

- React 18
- Vite 5
- React Router
- Socket.IO Client
- Recharts
- Framer Motion
- Three.js
- tsParticles
- Tailwind CSS/PostCSS

Backend:

- Node.js ES modules
- Express 4
- Socket.IO
- Passport
- Google OAuth 2.0 strategy
- GitHub OAuth strategy
- JSON Web Tokens
- Cookie parser
- Express session
- Helmet
- CORS
- PostgreSQL via `pg`

ML/offline tooling:

- Python
- pandas
- numpy
- scikit-learn
- XGBoost
- joblib
- FastAPI/Uvicorn for the optional ML API

## Prerequisites

Install these before running the project:

- Node.js 18 or newer.
- npm.
- Python 3.10 or newer if you want to use the ML scripts.
- PostgreSQL if you want persistent users instead of in-memory local users.

PostgreSQL is optional in local development. If the backend cannot connect to Postgres, it logs a warning and falls back to in-memory user storage. In-memory users disappear when the backend restarts.

## Quick Start

From the repository root:

```bash
npm run install:all
npm run dev
```

Open the frontend:

```text
http://localhost:5173
```

Check the public backend health endpoint:

```text
http://localhost:5001/health
```

After signing in, check the protected API health endpoint:

```text
http://localhost:5001/api/health
```

If port `5001` is already in use, stop the existing backend process and start the app again. The project is configured around a single main backend port instead of silently hopping to fallback ports.

## Environment Variables

The app works locally without `.env` files, but production and OAuth setups should define explicit secrets.

### Backend `.env`

Create `backend/.env` when needed:

```env
PORT=5001
NODE_ENV=development
FRONTEND_ORIGIN=http://localhost:5173

SESSION_SECRET=replace-with-a-long-random-secret
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=7d

DB_HOST=localhost
DB_PORT=5432
DB_NAME=sentinel_ai
DB_USER=postgres
DB_PASSWORD=

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:5001/auth/google/callback

GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_CALLBACK_URL=http://localhost:5001/auth/github/callback

OAUTH_DEMO_FALLBACK=true
JWT_DEMO_RECOVERY=true
DEMO_GOOGLE_EMAIL=google.operator@sentinel.local
DEMO_GITHUB_EMAIL=github.operator@sentinel.local
```

Important backend variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `5001` | Backend HTTP and Socket.IO port |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Main frontend origin for CORS and OAuth redirects |
| `SESSION_SECRET` | local fallback secret | Express session signing |
| `JWT_SECRET` | falls back to `SESSION_SECRET` | JWT signing and verification |
| `JWT_EXPIRES_IN` | `7d` | JWT lifetime |
| `DB_HOST` | `localhost` | PostgreSQL host |
| `DB_PORT` | `5432` | PostgreSQL port |
| `DB_NAME` | `sentinel_ai` | PostgreSQL database name |
| `DB_USER` | `postgres` | PostgreSQL user |
| `DB_PASSWORD` | unset | PostgreSQL password |
| `GOOGLE_CLIENT_ID` | unset | Enables Google OAuth when paired with secret |
| `GOOGLE_CLIENT_SECRET` | unset | Google OAuth secret |
| `GOOGLE_CALLBACK_URL` | `http://localhost:5001/auth/google/callback` | Google OAuth callback |
| `GITHUB_CLIENT_ID` | unset | Enables GitHub OAuth when paired with secret |
| `GITHUB_CLIENT_SECRET` | unset | GitHub OAuth secret |
| `GITHUB_CALLBACK_URL` | `http://localhost:5001/auth/github/callback` | GitHub OAuth callback |
| `OAUTH_DEMO_FALLBACK` | enabled outside production | Allows local fallback OAuth demo users after OAuth callback errors |
| `JWT_DEMO_RECOVERY` | enabled outside production | Allows local credential password recovery behavior |

### Frontend `.env`

Create `frontend/.env` when the backend URL differs from the default:

```env
VITE_API_ORIGIN=http://localhost:5001
```

The frontend defaults to `http://localhost:5001`, so this file is optional for local development.

## Authentication

Sentinel AI supports three authentication paths:

1. Email/password signup.
2. Email/password login.
3. OAuth login through Google or GitHub when provider credentials are configured.

Credential users are validated with:

- Name required for signup and must be at least 2 characters.
- Email must be valid.
- Password must be at least 8 characters.
- Passwords are hashed with PBKDF2-SHA256 before storage.

Auth state uses:

- `sentinel_auth_token` HTTP-only cookie from the backend.
- `sentinel_jwt` local storage token used by frontend fetch calls and Socket.IO auth.
- JWT issuer `sentinel-ai`.
- JWT audience `sentinel-dashboard`.

Protected frontend routes:

| Route | Behavior |
| --- | --- |
| `/` | Login screen when signed out, redirects to dashboard when signed in |
| `/login` | Redirects to `/` |
| `/dashboard` | Protected dashboard |
| `*` | Redirects to `/` |

## Running The App

### Full Dev Mode

Run backend and frontend together:

```bash
npm run dev
```

This uses `concurrently` to run:

```bash
npm run dev --prefix backend
npm run dev --prefix frontend
```

### Backend Only

```bash
npm run start-backend
```

Or directly:

```bash
npm start --prefix backend
```

### Frontend Only

```bash
npm run dev --prefix frontend
```

The frontend uses strict port `5173`. If the port is busy, stop the existing Vite process before starting a new one.

## API Reference

Public endpoints:

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Public backend service health |
| `POST` | `/auth/signup` | Create credential user and return JWT |
| `POST` | `/auth/login` | Sign in credential user and return JWT |
| `POST` | `/auth/logout` | Clear auth cookie/session |
| `GET` | `/auth/me` | Current user profile, requires auth |
| `GET` | `/auth/google` | Start Google OAuth |
| `GET` | `/auth/google/callback` | Google OAuth callback |
| `GET` | `/auth/github` | Start GitHub OAuth |
| `GET` | `/auth/github/callback` | GitHub OAuth callback |

Protected `/api` endpoints require a valid cookie or `Authorization: Bearer <token>` header:

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Backend status, model name, inference mode, active port, uptime |
| `GET` | `/api/me` | Current authenticated user |
| `GET` | `/api/dashboard` | Full dashboard snapshot: servers, alerts, reports, summary |
| `GET` | `/api/servers` | All server telemetry profiles |
| `GET` | `/api/servers/:id` | Single server telemetry profile |
| `GET` | `/api/summary` | Fleet summary counts and average health |
| `GET` | `/api/alerts` | Active alert list |
| `GET` | `/api/reports` | Maintenance report list |
| `GET` | `/api/predict` | Demo prediction for the first server |
| `POST` | `/api/predict` | Prediction for a metric payload |
| `POST` | `/api/telemetry` | Create a new telemetry server profile |

### Auth Payloads

Signup:

```json
{
  "name": "Operator",
  "email": "operator@example.com",
  "password": "password123"
}
```

Login:

```json
{
  "email": "operator@example.com",
  "password": "password123"
}
```

Successful auth response:

```json
{
  "success": true,
  "token": "jwt-token",
  "user": {
    "id": 1,
    "name": "Operator",
    "email": "operator@example.com",
    "provider": "credentials",
    "role": "operator",
    "is_verified": true
  }
}
```

### Prediction Payload

The Node runtime prediction model expects these fields:

```json
{
  "cpu": 84,
  "ram": 76,
  "disk": 91,
  "temperature": 69,
  "errorRate": 1.05,
  "latency": 135,
  "throughput": 160,
  "responseTime": 220,
  "activeProcesses": 192,
  "uptimeHours": 680
}
```

Minimal useful fields for prediction are:

```json
{
  "cpu": 84,
  "ram": 76,
  "disk": 91,
  "temperature": 69,
  "errorRate": 1.05
}
```

Prediction response:

```json
{
  "probability": 82,
  "riskLevel": "High risk",
  "dangerLabel": "Critical alert",
  "recommendation": "Scale pods and clear logs",
  "rootCause": "CPU saturation",
  "healthScore": 18,
  "estimatedDowntime": "18 mins",
  "predictedConfidence": "98%",
  "explanation": [
    {
      "label": "CPU",
      "value": "84%",
      "weight": 0.84
    }
  ]
}
```

### Telemetry Ingestion Payload

```json
{
  "id": "srv-custom-01",
  "name": "Custom API Node",
  "role": "API",
  "owner": "Platform Team",
  "environment": "production",
  "cpu": 72,
  "ram": 68,
  "disk": 59,
  "temperature": 64,
  "errorRate": 0.8,
  "latency": 112,
  "throughput": 210,
  "responseTime": 185,
  "activeProcesses": 150,
  "uptimeHours": 850
}
```

The backend fills missing `id`, `name`, `role`, `owner`, and `environment` values when possible.

## Realtime Telemetry

Socket.IO runs on the same backend origin as REST:

```text
http://localhost:5001
```

The client connects with:

- `auth.token` from local storage.
- `withCredentials: true`.
- `websocket` and `polling` transports.

The backend verifies either:

- `socket.handshake.auth.token`
- or the `sentinel_auth_token` cookie.

Realtime event:

| Event | Direction | Description |
| --- | --- | --- |
| `telemetryUpdate` | server to client | Sends `{ servers, alerts, reports, summary }` |
| `requestUpdate` | client to server | Asks backend to refresh server state and emit an update |

The backend refreshes telemetry every 5 seconds and emits updated fleet state to connected clients.

## Machine Learning Workflow

The dashboard does not need the Python ML API during normal development. The Node backend trains a lightweight built-in logistic regression model in memory and combines it with operational thresholds for predictable demo behavior.

Python ML tooling is still included for offline experimentation and model artifacts.

### Install Python Dependencies

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r ml/requirements.txt
```

On macOS/Linux, activate with:

```bash
source .venv/bin/activate
```

### Generate Synthetic Dataset

```bash
npm run gen-data
```

This writes:

```text
datasets/server_telemetry.csv
```

The generated dataset contains 100,000 synthetic rows with CPU, RAM, disk, temperature, latency, throughput, error rate, response time, active processes, uptime, health score, and failure label.

### Preprocess Dataset

```bash
python ml/preprocess.py
```

This writes:

```text
datasets/server_telemetry_clean.csv
```

### Train Model

```bash
npm run train-ml
```

The training script compares:

- Logistic regression.
- Random forest.
- XGBoost.

It selects the best model by ROC AUC and writes:

```text
ml/models/model.pkl
```

### Evaluate Model

```bash
python ml/evaluate_model.py
```

Evaluation prints accuracy, ROC AUC, classification report, confusion matrix, and feature importances when supported by the selected model.

### Optional Python ML API

The optional FastAPI service can be started with:

```bash
python ml/api.py
```

It exposes:

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Model status and feature list |
| `POST` | `/predict` | Prediction from full ML feature payload |

The optional Python API uses snake_case fields such as `error_rate`, `response_time`, `active_processes`, and `uptime_hours`. The Node runtime API uses camelCase fields such as `errorRate`, `responseTime`, `activeProcesses`, and `uptimeHours`.

## Frontend Experience

The frontend is organized around a protected dashboard and a secure login screen.

Important frontend files:

| File | Purpose |
| --- | --- |
| `frontend/src/main.jsx` | React entry point |
| `frontend/src/App.jsx` | App route wrapper |
| `frontend/src/routes.jsx` | Route definitions and home redirect logic |
| `frontend/src/ProtectedRoute.jsx` | Dashboard route protection |
| `frontend/src/context/AuthContext.jsx` | Auth state, token import from OAuth redirect, login/logout helpers |
| `frontend/src/services/authService.js` | REST auth helpers and token storage |
| `frontend/src/pages/Login.jsx` | Email/password and OAuth login UI |
| `frontend/src/pages/Dashboard.jsx` | Main dashboard, REST loading, Socket.IO subscription, prediction lab, PDF download |
| `frontend/src/styles.css` | Main app styling |

Dashboard components:

| Component | Purpose |
| --- | --- |
| `AnimatedBackground` | Animated login/dashboard background |
| `ThreatRadarPanel` | Threat score, alert count, signal charts, command queue |
| `LiveThinkingConsole` | Live reasoning/activity console |
| `WorldMapCard` | Global telemetry mesh visualization |
| `DigitalTwinCard` | Active server digital twin summary |
| `FloatingAICore` | Animated AI core visual |
| `IncidentReportGenerator` | Typewriter-style incident report stream |

## Backend Behavior

Important backend files:

| File | Purpose |
| --- | --- |
| `backend/server.js` | Express app, Socket.IO server, telemetry model, API routes |
| `backend/routes/authRoutes.js` | Auth and OAuth routes |
| `backend/controllers/authController.js` | Signup, login, logout, profile, OAuth completion |
| `backend/services/authService.js` | Credential validation, password hashing, provider user lookup |
| `backend/services/jwtService.js` | JWT creation, verification, cookie options |
| `backend/middleware/authMiddleware.js` | REST auth guard |
| `backend/middleware/auth.js` | REST auth alias and Socket.IO token verification |
| `backend/config/passport.js` | Google/GitHub Passport strategy setup |
| `backend/config/db.js` | User table setup and fallback user store |
| `backend/models/userModel.js` | User persistence queries |

Startup sequence:

1. Load environment variables.
2. Configure CORS for local Vite origins and `FRONTEND_ORIGIN`.
3. Initialize Helmet, CORS, cookies, sessions, Passport, and JSON parsing.
4. Mount `/auth` routes.
5. Protect `/api` routes.
6. Ensure the `users` table exists if PostgreSQL is available.
7. Fall back to in-memory users if PostgreSQL is unavailable.
8. Initialize server telemetry state.
9. Start Express and Socket.IO on `PORT`.
10. Refresh telemetry and emit updates every 5 seconds.

Built-in server profiles:

- App Server 01
- Compute Node 02
- Database Pool 05
- API Gateway 04
- Cache Cluster 07
- Telemetry Hub 09

Risk levels:

| Probability | Risk Level | Danger Label |
| --- | --- | --- |
| `> 92%` | `Critical` | `Imminent failure` |
| `> 78%` | `High risk` | `Critical alert` |
| `> 60%` | `Warning` | `Performance degradation` |
| `> 45%` | `Watch` | `Increased variance` |
| otherwise | `Healthy` | `Operational` |

## Folder Structure

```text
.
|-- README.md
|-- package.json
|-- package-lock.json
|-- backend
|   |-- package.json
|   |-- server.js
|   |-- config
|   |   |-- db.js
|   |   `-- passport.js
|   |-- controllers
|   |   `-- authController.js
|   |-- middleware
|   |   |-- auth.js
|   |   `-- authMiddleware.js
|   |-- models
|   |   `-- userModel.js
|   |-- routes
|   |   `-- authRoutes.js
|   `-- services
|       |-- authService.js
|       `-- jwtService.js
|-- frontend
|   |-- package.json
|   |-- index.html
|   |-- vite.config.js
|   |-- tailwind.config.js
|   |-- postcss.config.js
|   `-- src
|       |-- App.jsx
|       |-- main.jsx
|       |-- routes.jsx
|       |-- ProtectedRoute.jsx
|       |-- styles.css
|       |-- assets
|       |-- components
|       |-- context
|       |-- hooks
|       |-- pages
|       `-- services
|-- ml
|   |-- api.py
|   |-- evaluate_model.py
|   |-- generate_dataset.py
|   |-- preprocess.py
|   |-- requirements.txt
|   |-- train_model.py
|   `-- models
|       `-- model.pkl
`-- datasets
    `-- server_telemetry.csv
```

## Useful Commands

Root commands:

| Command | Purpose |
| --- | --- |
| `npm run install:all` | Install backend and frontend dependencies |
| `npm run dev` | Run backend and frontend together |
| `npm run start-backend` | Start backend only |
| `npm run start-all` | Start backend and frontend dev server |
| `npm run gen-data` | Generate synthetic telemetry dataset |
| `npm run train-ml` | Train offline ML model |

Frontend commands:

| Command | Purpose |
| --- | --- |
| `npm run dev --prefix frontend` | Start Vite frontend |
| `npm run build --prefix frontend` | Build frontend for production |
| `npm run preview --prefix frontend` | Preview built frontend |

Backend commands:

| Command | Purpose |
| --- | --- |
| `npm run dev --prefix backend` | Start backend with Node watch mode |
| `npm start --prefix backend` | Start backend normally |

Python commands:

| Command | Purpose |
| --- | --- |
| `pip install -r ml/requirements.txt` | Install ML dependencies |
| `python ml/generate_dataset.py` | Generate dataset |
| `python ml/preprocess.py` | Clean dataset |
| `python ml/train_model.py` | Train and save model |
| `python ml/evaluate_model.py` | Evaluate saved model |
| `python ml/api.py` | Start optional FastAPI ML service |

## Troubleshooting

### Frontend Cannot Reach Backend

Check that the backend is running:

```text
http://localhost:5001/health
```

If you changed the backend URL, set:

```env
VITE_API_ORIGIN=http://localhost:5001
```

in `frontend/.env`.

### Protected API Returns 401

Sign in again from:

```text
http://localhost:5173
```

The app requires a valid JWT cookie or `Authorization: Bearer <token>` header for `/api/*`.

### Socket Shows Offline

Make sure:

- The backend is running.
- You are signed in.
- The stored JWT has not expired.
- The frontend origin is allowed by backend CORS.

### Google Or GitHub Login Says Not Configured

Add provider credentials to `backend/.env`:

```env
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GITHUB_CLIENT_ID=...
GITHUB_CLIENT_SECRET=...
```

Then restart the backend.

### PostgreSQL Is Not Running

For local development, this is allowed. The backend falls back to in-memory users and logs a warning.

For persistent users, start PostgreSQL and configure:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=sentinel_ai
DB_USER=postgres
DB_PASSWORD=your-password
```

The backend creates or updates the `users` table automatically.

### Port 5001 Is Busy

Stop the old backend process and start again. The backend exits cleanly when `5001` is already in use.

### Port 5173 Is Busy

The frontend uses Vite strict port mode. Stop the existing Vite process before running the frontend again.

### Python Model File Missing

The optional Python API requires:

```text
ml/models/model.pkl
```

Generate data and train the model:

```bash
npm run gen-data
npm run train-ml
```

## Production Notes

Before deploying:

- Set strong `SESSION_SECRET` and `JWT_SECRET` values.
- Set `NODE_ENV=production`.
- Use HTTPS so secure cookies work correctly.
- Set `FRONTEND_ORIGIN` to the deployed frontend origin.
- Configure production OAuth callback URLs with Google and GitHub.
- Disable demo recovery/fallback behavior with `OAUTH_DEMO_FALLBACK=false` and `JWT_DEMO_RECOVERY=false`.
- Use a managed PostgreSQL database for persistent users.
- Build the frontend with `npm run build --prefix frontend`.
- Decide whether the optional Python ML API is needed in production. The current dashboard runtime does not depend on it.

## Current Runtime Summary

- Frontend: React/Vite on `http://localhost:5173`.
- Backend: Express + Socket.IO on `http://localhost:5001`.
- Auth: credential login/signup, optional Google/GitHub OAuth, JWT cookies, bearer tokens.
- Database: optional PostgreSQL users with local in-memory fallback.
- Prediction: built-in Node model at runtime.
- Python ML: available offline and optional, not required for dashboard startup.
