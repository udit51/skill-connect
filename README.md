# Skill Connect

A full-stack **Collaborative Skill Exchange Platform with Real-Time Workspace** built with the MERN stack, Socket.io, Tailwind CSS, and Redis-backed JWT revocation (with automatic in-memory fallback).

Skill Connect enables peers to list skills they **offer** and skills they **want** to learn, discover automated mutual skill matches, send and accept exchange requests, and collaborate inside real-time workspaces featuring live document editing, Git-style version snapshots & restore, persistent chat, up to 3-person group collaboration, and a reputation points system.

---

## Table of Contents

1. [Project Overview & Architecture](#1-project-overview--architecture)
2. [Tech Stack & Folder Structure](#2-tech-stack--folder-structure)
3. [Environment Variables](#3-environment-variables)
4. [Setup & Run Instructions](#4-setup--run-instructions)
5. [API Endpoint & Socket.io Documentation](#5-api-endpoint--socketio-documentation)
6. [Core Workflows & Reputation System](#6-core-workflows--reputation-system)
7. [Known Limitations & Future Scope](#7-known-limitations--future-scope)

---

## 1. Project Overview & Architecture

Skill Connect follows a decoupled **Client–Server MVC architecture** with a real-time WebSocket layer:

```text
+-------------------------------------------------------------------------+
|                    React + Vite + Tailwind CSS Client                   |
|  - AuthContext / SocketContext / ToastContext                           |
|  - Pages: Dashboard, ExploreSkills, Matches, Workspace, Profile         |
|  - REST via Axios (Bearer JWT)  |  WebSockets via socket.io-client      |
+------------------------------------+------------------------------------+
                                     |
                      HTTP /api/*    |    WS /socket.io
                                     v
+-------------------------------------------------------------------------+
|                 Node.js + Express + Socket.io Server (MVC)              |
|                                                                         |
|  +-----------------------+          +--------------------------------+  |
|  | Express REST Routes   |          | Socket.io Handler              |  |
|  | - /api/auth           |          | - JWT handshake & blacklist    |  |
|  | - /api/skills         |          | - Room: workspace:<id>         |  |
|  | - /api/exchanges      |          | - join_workspace / send_message|  |
|  | - /api/workspaces     |          | - workspace_edit / broadcasts  |  |
|  +-----------+-----------+          +---------------+----------------+  |
|              |                                      |                   |
|              v                                      v                   |
|  +-------------------------------------------------------------------+  |
|  | Controllers & Middleware                                          |  |
|  | - authMiddleware (JWT verify + blacklist check)                   |  |
|  | - validateMiddleware (express-validator -> unified 400 shape)     |  |
|  | - errorMiddleware (404 / CastError / 11000 / ValidationError)     |  |
|  +------------------+-----------------------------+------------------+  |
|                     |                             |                     |
|                     v                             v                     |
|          +--------------------+        +---------------------------+    |
|          | MongoDB (Mongoose) |        | Redis (ioredis)           |    |
|          | - User             |        | - JWT blacklist (jti/tok) |    |
|          | - Skill            |        | - Automatic Map + TTL     |    |
|          | - ExchangeRequest  |        |   in-memory fallback if   |    |
|          | - Workspace        |        |   Redis is unavailable    |    |
|          | - Message          |        +---------------------------+    |
|          +--------------------+                                         |
+-------------------------------------------------------------------------+
```

### Architectural Highlights
- **MVC Backend (`server/`)**: Clean separation of Mongoose `models/`, Express `routes/`, business-logic `controllers/`, validation/auth/error `middleware/`, and real-time `sockets/`.
- **Unified Error Contract**: Every REST error (`400`, `401`, `403`, `404`, `409`, `500`) returns `{ success: false, message, errors }`.
- **Resilient JWT Revocation**: `POST /api/auth/logout` blacklists both the token `jti` and raw JWT in Redis (`EX` TTL matching remaining token lifetime). If Redis is offline, `server/config/redis.js` seamlessly switches to an in-memory `Map` with TTL expiration timers so authentication and logout never crash the server.
- **Authenticated Real-Time Rooms**: Socket.io enforces JWT + blacklist verification during the connection handshake and checks workspace participant membership on `join_workspace`, `send_message`, and `workspace_edit`.

---

## 2. Tech Stack & Folder Structure

### Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React `^18.3.1`, Vite `^6.0.3` | Component UI and fast dev/build tooling |
| **Styling & Icons** | Tailwind CSS `^3.4.17`, Lucide React `^0.468.0` | Utility-first responsive styling and iconography |
| **Routing & HTTP** | React Router DOM `^6.28.0`, Axios `^1.7.9` | Protected routes and JWT-authenticated API requests |
| **Backend Runtime** | Node.js (CommonJS), Express `^4.21.2` | REST API server and middleware pipeline |
| **Database** | MongoDB, Mongoose `^8.9.5` | Persistent storage for users, skills, exchanges, workspaces, and messages |
| **Real-Time** | Socket.io `^4.8.1`, `socket.io-client` `^4.8.1` | Live workspace editing, real-time chat, and workspace event broadcasts |
| **Auth & Validation** | `jsonwebtoken` `^9.0.2`, `bcryptjs` `^2.4.3`, `express-validator` `^7.2.1` | 7-day JWT auth, password hashing, and request payload validation |
| **Cache / Blacklist** | Redis (`ioredis` `^5.4.2`) + in-memory `Map` fallback | Revoked JWT storage with TTL expiration |
| **Testing (Dev)** | `mongodb-memory-server` `^12.0.0` | Ephemeral in-memory MongoDB option (`--in-memory`) for `scripts/testApi.js` |

### Folder Structure

```text
skill-connect/
├── .gitignore
├── README.md
├── client/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vite.config.js               # Dev server on :5173 + /api & /socket.io proxy
│   └── src/
│       ├── App.jsx                  # Route definitions & context providers
│       ├── index.css
│       ├── main.jsx
│       ├── components/
│       │   ├── ChatBox.jsx          # Real-time Socket.io chat with REST fallback
│       │   ├── ExchangeRequestModal.jsx
│       │   ├── Navbar.jsx
│       │   ├── ProtectedRoute.jsx
│       │   ├── SkillCard.jsx
│       │   ├── ToastContainer.jsx
│       │   └── WorkspaceEditor.jsx  # Live-synced editor + version commit/restore drawer
│       ├── context/
│       │   ├── AuthContext.jsx
│       │   ├── SocketContext.jsx
│       │   └── ToastContext.jsx
│       ├── pages/
│       │   ├── Dashboard.jsx        # Active/completed workspaces & incoming/outgoing requests
│       │   ├── ExploreSkills.jsx    # Search & filter all skills
│       │   ├── Login.jsx
│       │   ├── Matches.jsx          # Automated skill matches & one-click requests
│       │   ├── Profile.jsx          # Profile bio & personal skills CRUD
│       │   ├── Register.jsx
│       │   └── Workspace.jsx        # Collaborative editor, chat, 3rd-user invite & completion
│       └── services/
│           └── api.js               # Axios instance, Bearer interceptor & 401 handler
└── server/
    ├── .env.example
    ├── package.json
    ├── server.js                    # Express app, /api/health, CORS, HTTP + Socket.io bootstrap
    ├── config/
    │   ├── db.js                    # Mongoose connection
    │   └── redis.js                 # ioredis client + Map/TTL fallback & JWT blacklist helpers
    ├── controllers/
    │   ├── authController.js
    │   ├── exchangeController.js
    │   ├── skillController.js
    │   └── workspaceController.js
    ├── middleware/
    │   ├── authMiddleware.js        # Bearer JWT verification & blacklist check
    │   ├── errorMiddleware.js       # 404 & unified JSON error handler
    │   └── validateMiddleware.js    # express-validator 400 formatter
    ├── models/
    │   ├── ExchangeRequest.js
    │   ├── Message.js
    │   ├── Skill.js
    │   ├── User.js
    │   └── Workspace.js             # Includes embedded versionSchema & max-3 participants check
    ├── routes/
    │   ├── authRoutes.js
    │   ├── exchangeRoutes.js
    │   ├── skillRoutes.js
    │   └── workspaceRoutes.js
    ├── scripts/
    │   └── testApi.js               # End-to-end REST & Socket.io verification suite
    └── sockets/
        └── socketHandler.js         # Socket.io auth, rooms & real-time event handlers
```

---

## 3. Environment Variables

### Server (`server/.env.example`)

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/skill-connect
JWT_SECRET=your_super_secret_jwt_key
REDIS_URL=redis://127.0.0.1:6379
CLIENT_URL=http://localhost:5173
```

| Variable | Required | Default in Code | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `5000` | HTTP and Socket.io server port |
| `MONGO_URI` | Yes | `mongodb://127.0.0.1:27017/skill-connect` | MongoDB connection string |
| `JWT_SECRET` | Yes (prod) | `your_super_secret_jwt_key` | Secret used to sign and verify 7-day JWTs |
| `REDIS_URL` | No | `redis://127.0.0.1:6379` | Redis connection URL for JWT blacklisting (falls back to in-memory `Map` if unreachable) |
| `CLIENT_URL` | No | `http://localhost:5173` | Allowed CORS origin for Express and Socket.io |

### Client (`client/.env.example`)

```env
VITE_API_URL=http://localhost:5000/api
```

| Variable | Required | Default in Code | Description |
| :--- | :--- | :--- | :--- |
| `VITE_API_URL` | No | `http://localhost:5000/api` | Base URL for Axios REST calls; Socket.io URL is derived by stripping `/api` |

> Note: `client/vite.config.js` also proxies `/api` and `/socket.io` (with `ws: true`) to `http://localhost:5000` during local Vite development.

---

## 4. Setup & Run Instructions

### Prerequisites
- **Node.js** (v18+ recommended, for native `fetch` and `WebSocket` support in `testApi.js`)
- **MongoDB** running locally on `127.0.0.1:27017` or a MongoDB Atlas URI
- **Redis** (optional) running on `127.0.0.1:6379`

### Redis & Graceful In-Memory Fallback Behavior
- On startup, `server/config/redis.js` attempts a non-blocking connection to `REDIS_URL` (`connectTimeout: 2000`, `maxRetriesPerRequest: 1`, `enableOfflineQueue: false`).
- If Redis is not running or drops mid-session, the server logs a warning and automatically uses an in-memory `Map` with `setTimeout(...).unref()` TTL cleanup for `blacklist:jti:<jti>` and `blacklist:token:<token>` keys.
- You can inspect the active mode anytime via `GET /api/health`, which returns `"redisFallback": true` when running in fallback mode or `"redisFallback": false` when connected to Redis.

### 1. Start MongoDB (and optionally Redis)
Ensure your MongoDB service is running and reachable at `MONGO_URI`. Optionally start Redis if you want persistent/shared token revocation across restarts.

### 2. Configure & Start the Backend

```bash
cd server
npm install
cp .env.example .env   # On Windows PowerShell: Copy-Item .env.example .env
# Edit .env with your MONGO_URI, JWT_SECRET, etc.
npm run dev            # Runs: node --watch server.js (or use `npm start` for node server.js)
```

Verify the server is healthy:
```bash
curl http://localhost:5000/api/health
# Expected: {"success":true,"status":"ok","mongoConnected":true,"redisFallback":false}
```
    
### 3. Configure & Start the Frontend

```bash
cd client
npm install
cp .env.example .env   # On Windows PowerShell: Copy-Item .env.example .env
npm run dev            # Starts Vite dev server at http://localhost:5173
```

To create a production frontend bundle:
```bash
cd client
npm run build
npm run preview
```

### 4. Run End-to-End API & Socket.io Verification (`testApi.js`)

**Option A — Against a running server and `MONGO_URI`** (with MongoDB connected and `server.js` running on port `5000`):

```bash
cd server
node scripts/testApi.js
```

Optional overrides if your server runs on another host/port:
```bash
API_BASE_URL=http://localhost:5000/api SOCKET_URL=http://localhost:5000 node scripts/testApi.js
```

**Option B — Self-contained in-memory mode** (spins up an ephemeral `MongoMemoryServer` and spawns `server.js` on a free port with Redis in-memory fallback, then shuts both down cleanly):

```bash
cd server
node scripts/testApi.js --in-memory
```

> Note: `--in-memory` requires executing the cached `mongodb-memory-server` `mongod` binary; in restricted Windows environments with Application Control policies blocking cached binaries, use Option A against a permitted local or Atlas `MONGO_URI`.

`testApi.js` validates health checks, error response shapes, registration/login/logout JWT blacklisting (across both REST and Socket.io), skills CRUD/filters/ownership, automated mutual matching, exchange accept/reject + auto-workspace creation, 3rd-user invite & max-3 enforcement, draft save, version commits/restore, live Socket.io edits & persisted chat, and `+50` reputation points upon workspace completion.

---

## 5. API Endpoint & Socket.io Documentation

All protected REST endpoints require the header:
```http
Authorization: Bearer <jwt_token>
```

All error responses follow the unified format:
```json
{
  "success": false,
  "message": "Human-readable error summary",
  "errors": [{ "field": "email", "message": "Valid email is required" }]
}
```

### REST API Endpoints

#### System
| Method | Path | Auth | Request Query / Body | Response Summary |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | No | — | `200` `{ success: true, status: "ok", mongoConnected, redisFallback }` |

#### Auth & Users (`/api/auth`)
| Method | Path | Auth | Request Query / Body | Response Summary |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | No | Body: `{ name, email, password (min 6), bio? }` | `201` `{ success: true, token, user }`; `409` on duplicate email |
| `POST` | `/api/auth/login` | No | Body: `{ email, password }` | `200` `{ success: true, token, user }`; `401` on invalid credentials |
| `POST` | `/api/auth/logout` | Yes | — | `200` `{ success: true, message }`; blacklists token `jti` & raw token |
| `GET` | `/api/auth/me` | Yes | — | `200` `{ success: true, user }` |
| `PUT` | `/api/auth/profile` | Yes | Body: `{ name?, bio? }` | `200` `{ success: true, user }` |
| `GET` | `/api/auth/users` | Yes | Query: `q?` (matches `name` or `email`, case-insensitive) | `200` `{ success: true, users }` (max 20, excludes current user) |

#### Skills (`/api/skills`)
| Method | Path | Auth | Request Query / Body | Response Summary |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/skills` | No | Query: `q?`, `category?`, `type?` (`offer`\|`want`), `proficiency?` (`Beginner`\|`Intermediate`\|`Advanced`\|`Expert`), `userId?` | `200` `{ success: true, skills }` populated with owner details |
| `GET` | `/api/skills/my` | Yes | — | `200` `{ success: true, skills }` belonging to current user |
| `POST` | `/api/skills` | Yes | Body: `{ title, category, type, proficiency, description? }` | `201` `{ success: true, skill }` |
| `PUT` | `/api/skills/:id` | Yes (owner) | Body: `{ title?, category?, type?, proficiency?, description? }` | `200` `{ success: true, skill }`; `403` if not owner |
| `DELETE` | `/api/skills/:id` | Yes (owner) | — | `200` `{ success: true, message }`; `403` if not owner |

#### Matching & Exchanges (`/api/exchanges`)
| Method | Path | Auth | Request Query / Body | Response Summary |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/exchanges/matches` | Yes | — | `200` `{ success: true, matches }` ranked by mutual status, `matchScore`, and `reputationPoints` |
| `GET` | `/api/exchanges` | Yes | — | `200` `{ success: true, incoming, outgoing }` |
| `POST` | `/api/exchanges` | Yes | Body: `{ recipientId` (or `recipient`), `offeredSkillId?` (or `offeredSkill`), `requestedSkillId?` (or `requestedSkill`), `message?` `}` | `201` `{ success: true, exchange }` (`400` if targeting self) |
| `PUT` | `/api/exchanges/:id/accept` | Yes (recipient) | — | `200` `{ success: true, exchange, workspace }`; auto-creates active `Workspace` |
| `PUT` | `/api/exchanges/:id/reject` | Yes (recipient) | — | `200` `{ success: true, exchange }` with `status: "rejected"` |

#### Collaborative Workspaces (`/api/workspaces`)
| Method | Path | Auth | Request Query / Body | Response Summary |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/workspaces` | Yes | — | `200` `{ success: true, workspaces }` where user is a participant |
| `GET` | `/api/workspaces/:id` | Yes (participant) | — | `200` `{ success: true, workspace, messages }` |
| `PUT` | `/api/workspaces/:id/content` | Yes (participant) | Body: `{ content }` (string) | `200` `{ success: true, workspace }`; emits `workspace_edited` |
| `POST` | `/api/workspaces/:id/versions` | Yes (participant) | Body: `{ message, content? }` | `201` `{ success: true, version, workspace }`; emits `version_updated` (`created`) |
| `POST` | `/api/workspaces/:id/versions/:versionId/restore` | Yes (participant) | — | `200` `{ success: true, message, restoredVersion, workspace }`; emits `version_updated` (`restored`) & `workspace_edited` |
| `POST` | `/api/workspaces/:id/invite` | Yes (participant) | Body: `{ userId }` or `{ email }` | `200` `{ success: true, message, invitedUser, workspace }`; enforces max 3 participants, emits `member_invited` |
| `POST` | `/api/workspaces/:id/complete` | Yes (participant) | — | `200` `{ success: true, message, pointsAwarded: 50, workspace }`; awards `+50` reputation points once, emits `workspace_completed` |
| `POST` | `/api/workspaces/:id/messages` | Yes (participant) | Body: `{ text }` (1–2000 chars) | `201` `{ success: true, message }`; persists message & emits `receive_message` |

---

### Socket.io Events

Clients authenticate during the Socket.io handshake via `auth: { token }` (or `Authorization: Bearer <token>` header). Revoked/blacklisted tokens are rejected at handshake. Rooms are scoped per workspace as `workspace:<workspaceId>`.

#### Client -> Server Events
| Event | Payload | Ack / Behavior |
| :--- | :--- | :--- |
| `join_workspace` | `{ workspaceId }` (or `workspaceId` string) | Verifies participant membership; joins `workspace:<workspaceId>`; optional `ack({ success, room \| message })` |
| `leave_workspace` | `{ workspaceId }` (or `workspaceId` string) | Leaves `workspace:<workspaceId>` |
| `send_message` | `{ workspaceId, text }` | Verifies participant, saves `Message` to MongoDB, emits `receive_message` to room; optional `ack({ success, message })` |
| `workspace_edit` | `{ workspaceId, content }` | Verifies participant and broadcasts `workspace_edited` to all other sockets in the room |

#### Server -> Client Events
| Event | Trigger | Payload |
| :--- | :--- | :--- |
| `receive_message` | Socket `send_message` or REST `POST /api/workspaces/:id/messages` | Populated `Message` object (`_id`, `workspace`, `sender`, `text`, `createdAt`) |
| `workspace_edited` | Socket `workspace_edit`, REST `PUT /content`, or `POST /versions/:versionId/restore` | `{ workspaceId, content, editor: { _id, name }, updatedAt }` |
| `version_updated` | `POST /api/workspaces/:id/versions` or `POST .../restore` | `{ workspaceId, action: "created" \| "restored", version, workspace, restoredBy? }` |
| `member_invited` | `POST /api/workspaces/:id/invite` | `{ workspaceId, invitedUser, invitedBy: { _id, name }, participants, workspace }` |
| `workspace_completed` | `POST /api/workspaces/:id/complete` | `{ workspaceId, completedBy: { _id, name }, pointsAwarded: 50, workspace }` |

---

## 6. Core Workflows & Reputation System

### 1. Authentication & Token Revocation
- Users register or log in to receive a 7-day JWT containing `{ id, jti }`.
- Passwords are salted and hashed with `bcryptjs` (`10` salt rounds) via a Mongoose `pre('save')` hook and excluded from JSON serialization (`select: false` + `toJSON` transform).
- Calling `POST /api/auth/logout` stores `blacklist:jti:<jti>` and `blacklist:token:<token>` in Redis (or the in-memory fallback) for the token's remaining TTL, immediately blocking further REST and Socket.io access with that token.

### 2. Skill Listing & Automated Matching
- Users publish skills tagged as `offer` or `want` with a `category`, `proficiency` (`Beginner`, `Intermediate`, `Advanced`, `Expert`), and `description`.
- `GET /api/exchanges/matches` compares the authenticated user's `want` skills against other users' `offer` skills (and vice versa) using case-insensitive exact/substring title matching:
  - **Mutual Match (`isMutual: true`)**: Peer offers a skill you want **and** wants a skill you offer.
  - **Match Score**: `matchedOfferedSkills * 10 + matchedWantedSkills * 15 + (isMutual ? 25 : 0)`.
  - Results are sorted by `isMutual` first, then `matchScore`, then peer `reputationPoints`.

### 3. Exchange Request -> Auto-Workspace Creation
- From Explore or Matches, a user sends an exchange request (`POST /api/exchanges`).
- Only the `recipient` can accept or reject (`403` otherwise).
- Accepting (`PUT /api/exchanges/:id/accept`) automatically provisions an `active` `Workspace` pre-populated with both participants and a Markdown starter template, and links `exchange.workspace`.

### 4. Real-Time Workspace, Versioning & 3-Person Collaboration
- **Live Editor**: Typing in `WorkspaceEditor` debounces (`250ms`) `workspace_edit` Socket.io events to keep peers synchronized in real time, while `Save Draft` persists changes to MongoDB.
- **Version Control**: `Commit Version` creates immutable numbered snapshots (`v1`, `v2`, ...) with author attribution and commit messages. Any participant can inspect history and click `Restore` to revert `workspace.content` to a prior snapshot.
- **Persistent Chat**: `ChatBox` sends messages over Socket.io (`send_message`) with automatic fallback to `POST /api/workspaces/:id/messages` if disconnected; all messages are persisted in MongoDB.
- **3rd User Invite**: Any current participant can invite a 3rd peer by user search (`GET /api/auth/users?q=`) or email (`POST /api/workspaces/:id/invite`). Both the controller and Mongoose schema enforce a hard cap of **3 participants**.

### 5. Reputation System
- Every new user starts with `reputationPoints: 0`.
- When any participant marks an active workspace complete (`POST /api/workspaces/:id/complete`):
  1. `workspace.status` transitions from `active` to `completed` (with `completedAt` and `completedBy` recorded).
  2. All current workspace participants (2 or 3 users) atomically receive **`+50` `reputationPoints`** via `User.updateMany(..., { $inc: { reputationPoints: 50 } })`.
  3. Subsequent completion requests on an already completed workspace are rejected (`400`) to prevent duplicate point farming.
  4. A `workspace_completed` Socket.io event notifies all connected participants in real time.

---

## 7. Known Limitations & Future Scope

1. **Text/JSON Workspace Versioning vs. Binary Object Storage (AWS S3)**
   - **Current**: `Workspace.content` and `Workspace.versions` store plain text/Markdown snapshots directly inside MongoDB documents (`versionSchema`).
   - **Future Scope**: Integrate AWS S3 (or S3-compatible object storage) with presigned URLs for uploading/versioning binary assets (PDFs, design files, code archives, audio/video recordings) alongside delta-based snapshot compression.

2. **Rule-Based Skill Matching vs. AI/Semantic Matching**
   - **Current**: `getMatches` performs case-insensitive exact and substring matching on `Skill.title` (`titleA === titleB || titleA.includes(titleB) || titleB.includes(titleA)`). Synonyms or related topics (e.g., `"JS"` vs. `"JavaScript"`, `"React"` vs. `"Frontend"`) do not match automatically.
   - **Future Scope**: Replace substring matching with vector embeddings / semantic similarity search (e.g., MongoDB Atlas Vector Search), skill taxonomy normalization, and weighted proficiency/availability compatibility scoring.

3. **Single-Node Socket.io & In-Memory Redis Fallback vs. Horizontal Scaling**
   - **Current**: Socket.io uses the default single-process in-memory adapter, and `server/config/redis.js` falls back to a process-local `Map` when Redis is unavailable. Across multiple backend instances, Socket.io broadcasts and fallback-blacklisted tokens are not shared.
   - **Future Scope**: Require managed Redis in production and attach `@socket.io/redis-adapter` so Socket.io rooms, real-time broadcasts, and JWT blacklists synchronize seamlessly across horizontally scaled Node.js instances.

4. **Last-Write-Wins Text Sync vs. CRDT / Operational Transformation**
   - **Current**: `workspace_edit` broadcasts the full `content` string on a 250ms debounce. Simultaneous edits from multiple users can overwrite each other's latest keystrokes.
   - **Future Scope**: Adopt CRDTs (e.g., Yjs) or Operational Transformation with cursor/presence awareness for conflict-free character-level collaborative editing.

5. **Security & Production Hardening**
   - **Current**: JWTs are valid for 7 days without refresh token rotation, email verification, password reset flows, or API rate limiting.
   - **Future Scope**: Add short-lived access tokens with refresh token rotation, `express-rate-limit` on auth/invite routes, email verification, and automated Jest/Supertest CI pipelines alongside `server/scripts/testApi.js`.
