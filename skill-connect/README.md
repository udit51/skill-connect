# Skill Connect

**A Collaborative Skill Exchange Platform with Real-Time Workspace**

Skill Connect is a full-stack peer-to-peer skill bartering and real-time collaboration platform built on the MERN stack, Socket.io, Tailwind CSS, and Redis-backed JWT revocation (with an automatic in-memory fallback). Users publish skills they **offer** and skills they **want** to learn, discover automated mutual skill matches, initiate structured exchange requests that automatically provision shared workspaces, and collaborate in 2–3 participant rooms featuring live document synchronization, Git-style version snapshots and restoration, persistent chat, and completion-based reputation rewards.

---

## Table of Contents

1. [Features & Functionality](#1-features--functionality)
2. [Technologies Used](#2-technologies-used)
3. [Application Architecture](#3-application-architecture)
4. [Setup & Installation Instructions](#4-setup--installation-instructions)
5. [Instructions to Run the Application](#5-instructions-to-run-the-application)
6. [Screenshots & Short Demonstration](#6-screenshots--short-demonstration)
7. [AI Development Experience — Using Code0](#7-ai-development-experience--using-code0)
8. [Specific Tasks Where Code0 Was Used During Development](#8-specific-tasks-where-code0-was-used-during-development)
9. [Known Limitations & Future Scope](#9-known-limitations--future-scope)

---

## 1. Features & Functionality

- **Authentication & Redis JWT Blacklist (with In-Memory Fallback)**
  - Email/password registration and login with `bcryptjs` password hashing (`10` salt rounds) and 7-day JWTs carrying unique `jti` identifiers.
  - `POST /api/auth/logout` revokes both the `jti` and raw token in Redis (`EX` TTL equal to remaining token lifetime).
  - If Redis is unavailable, `server/config/redis.js` automatically falls back to a process-local `Map` with TTL expiration timers, keeping revocation active across both REST (`authMiddleware.js`) and WebSocket handshakes (`socketHandler.js`) without crashing.

- **User Profiles & Skill Listing / Explore Search & Filters**
  - Users manage their display name, bio, offered skills, and wanted skills from the Profile page (`/profile`), backed by full CRUD endpoints (`/api/skills`).
  - Each skill specifies `title`, `category`, `type` (`offer` or `want`), `proficiency` (`Beginner`, `Intermediate`, `Advanced`, `Expert`), and `description`.
  - The Explore page (`/explore`) supports debounced keyword search (`q` across title, category, and description) plus category, type, and proficiency filters.

- **Automated Skill Matching & Barter Exchange Requests -> Auto-Workspace Creation**
  - `GET /api/exchanges/matches` automatically matches the user's `want` skills against peers' `offer` skills (and vice versa), flagging **Mutual Matches** (`isMutual: true`) and ranking candidates by `isMutual`, `matchScore`, and peer `reputationPoints`.
  - Users send exchange requests from Explore or Matches (`POST /api/exchanges`). When the recipient accepts (`PUT /api/exchanges/:id/accept`), the server automatically provisions an `active` collaborative `Workspace` pre-populated with both participants and a Markdown starter template.

- **Real-Time 2–3 User Collaborative Workspace**
  - **3rd-User Invite**: Any workspace participant can search users (`GET /api/auth/users?q=`) or enter an email to invite a third peer (`POST /api/workspaces/:id/invite`). Both `workspaceController.js` and `Workspace.js` enforce a maximum of **3 participants**.
  - **Live Markdown/Code Editor**: `WorkspaceEditor.jsx` broadcasts debounced (`250ms`) `workspace_edit` Socket.io events for real-time peer sync alongside explicit `Save Draft` persistence (`PUT /api/workspaces/:id/content`).
  - **Git-Style Version Commits & Restore**: Participants can commit numbered snapshots (`v1`, `v2`, ...) with commit messages (`POST /api/workspaces/:id/versions`), browse version history, and restore any prior snapshot (`POST /api/workspaces/:id/versions/:versionId/restore`), broadcasting `version_updated` and `workspace_edited` events to the room.
  - **Persistent Real-Time Chat**: `ChatBox.jsx` sends messages via Socket.io (`send_message` -> persisted in MongoDB `Message` collection -> broadcast via `receive_message`), with automatic REST fallback (`POST /api/workspaces/:id/messages`) when disconnected.

- **Reputation / Gamification System**
  - Users start with `0` `reputationPoints`.
  - Marking an active workspace completed (`POST /api/workspaces/:id/complete`) transitions its status to `completed`, records `completedAt` and `completedBy`, atomically awards **`+50` reputation points** to every current participant (2 or 3 users), broadcasts `workspace_completed`, and blocks duplicate completion calls (`400`).

---

## 2. Technologies Used

| Layer | Technology & Version | Role in Skill Connect |
| :--- | :--- | :--- |
| **Frontend Framework** | React `^18.3.1`, React DOM `^18.3.1` | Component-based SPA UI (`client/src/`) |
| **Build Tool & Dev Proxy** | Vite `^6.0.3`, `@vitejs/plugin-react` `^4.3.4` | Fast HMR dev server (`:5173`), `/api` & `/socket.io` proxy, production bundling |
| **Styling & Icons** | Tailwind CSS `^3.4.17`, PostCSS `^8.4.49`, Autoprefixer `^10.4.20`, Lucide React `^0.468.0` | Responsive utility-first design system and icons |
| **Routing & HTTP Client** | React Router DOM `^6.28.0`, Axios `^1.7.9` | Protected route guards and JWT request / `401` response interceptors |
| **Real-Time Client** | `socket.io-client` `^4.8.1` | Authenticated WebSocket connection (`SocketContext.jsx`) |
| **Backend Runtime & API** | Node.js (CommonJS), Express `^4.21.2`, CORS `^2.8.5`, `dotenv` `^16.4.7` | MVC REST API server (`server/server.js`) |
| **Database & ODM** | MongoDB, Mongoose `^8.9.5` | Schemas, indexes, password hooks, and embedded workspace version snapshots |
| **Real-Time Server** | Socket.io `^4.8.1` | Room-scoped (`workspace:<id>`) chat, live edits, invites, versions, and completion broadcasts |
| **Auth & Validation** | `jsonwebtoken` `^9.0.2`, `bcryptjs` `^2.4.3`, `express-validator` `^7.2.1` | 7-day JWT signing/verification, password hashing, and declarative request validation |
| **Cache / Token Revocation** | Redis (`ioredis` `^5.4.2`) + in-memory `Map` fallback | TTL-managed JWT blacklisting on logout |
| **E2E Dev Dependency** | `mongodb-memory-server` `^12.0.0` | Optional `--in-memory` ephemeral MongoDB runner for `server/scripts/testApi.js` |

---

## 3. Application Architecture

### High-Level Architecture Diagram

```text
+-------------------------------------------------------------------------+
|                    React + Vite + Tailwind CSS Client                   |
|  - Contexts: AuthContext, SocketContext, ToastContext                   |
|  - Pages: Login, Register, Dashboard, ExploreSkills, Matches,           |
|           Workspace, Profile                                            |
|  - REST via Axios (Bearer JWT)   |   WebSockets via socket.io-client    |
+------------------------------------+------------------------------------+
                                     |
                      HTTP /api/*    |    WS /socket.io
                                     v
+-------------------------------------------------------------------------+
|                 Node.js + Express + Socket.io Server (MVC)              |
|                                                                         |
|  +-----------------------+          +--------------------------------+  |
|  | Express REST Routes   |          | Socket.io Handler              |  |
|  | - /api/health         |          | - JWT handshake & blacklist    |  |
|  | - /api/auth           |          | - Room: workspace:<id>         |  |
|  | - /api/skills         |          | - join_workspace / send_message|  |
|  | - /api/exchanges      |          | - workspace_edit / broadcasts  |  |
|  | - /api/workspaces     |          |                                |  |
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

### Folder Structure

```text
skill-connect/
├── .gitignore
├── README.md
├── PROJECT_README.md
├── docs/
│   └── screenshots/
│       ├── login.png
│       ├── dashboard.png
│       ├── explore.png
│       ├── matches.png
│       ├── workspace.png
│       └── profile.png
├── client/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vite.config.js                  # Port 5173 + /api and /socket.io proxy
│   └── src/
│       ├── App.jsx                     # Router, ProtectedRoute, overflow-x-clip shell
│       ├── index.css
│       ├── main.jsx
│       ├── components/
│       │   ├── ChatBox.jsx             # Live Socket.io chat + REST fallback
│       │   ├── ExchangeRequestModal.jsx
│       │   ├── Navbar.jsx              # Sticky z-30 bar, lg breakpoint + mobile drawer
│       │   ├── ProtectedRoute.jsx
│       │   ├── SkillCard.jsx
│       │   ├── ToastContainer.jsx      # Bottom-right z-50 non-occluding alerts
│       │   └── WorkspaceEditor.jsx     # Real-time editor + version commit/restore drawer
│       ├── context/
│       │   ├── AuthContext.jsx
│       │   ├── SocketContext.jsx
│       │   └── ToastContext.jsx
│       ├── pages/
│       │   ├── Dashboard.jsx
│       │   ├── ExploreSkills.jsx
│       │   ├── Login.jsx
│       │   ├── Matches.jsx
│       │   ├── Profile.jsx
│       │   ├── Register.jsx
│       │   └── Workspace.jsx
│       └── services/
│           └── api.js                  # Axios instance, Bearer JWT & 401 handler
└── server/
    ├── .env.example
    ├── package.json
    ├── server.js                       # Express app, /api/health, CORS, HTTP + Socket.io
    ├── config/
    │   ├── db.js                       # Mongoose connection
    │   └── redis.js                    # ioredis + Map/TTL fallback & JWT blacklist
    ├── controllers/
    │   ├── authController.js
    │   ├── exchangeController.js
    │   ├── skillController.js
    │   └── workspaceController.js
    ├── middleware/
    │   ├── authMiddleware.js
    │   ├── errorMiddleware.js
    │   └── validateMiddleware.js
    ├── models/
    │   ├── ExchangeRequest.js
    │   ├── Message.js
    │   ├── Skill.js
    │   ├── User.js
    │   └── Workspace.js
    ├── routes/
    │   ├── authRoutes.js
    │   ├── exchangeRoutes.js
    │   ├── skillRoutes.js
    │   └── workspaceRoutes.js
    ├── scripts/
    │   └── testApi.js                  # 25-check E2E REST + Socket.io suite
    └── sockets/
        └── socketHandler.js
```

### Mongoose Data Models Summary

| Model | Key Fields | Constraints & Indexes |
| :--- | :--- | :--- |
| **User** (`User.js`) | `name`, `email`, `password` (`select: false`), `bio`, `reputationPoints` (default `0`) | Unique lowercase `email`; `pre('save')` `bcryptjs` hash; `toJSON` strips `password` & `__v` |
| **Skill** (`Skill.js`) | `user` (`ref: 'User'`), `title`, `category`, `type` (`'offer' \| 'want'`), `proficiency` (`Beginner`–`Expert`), `description` | Indexed on `user`, `category`, `type`, plus compound text index on `title`, `category`, `description` |
| **ExchangeRequest** (`ExchangeRequest.js`) | `sender`, `recipient`, `offeredSkill`, `requestedSkill`, `message`, `status` (`'pending' \| 'accepted' \| 'rejected'`), `workspace` | Indexed on `sender`, `recipient`, `status` |
| **Workspace** (`Workspace.js`) | `title`, `participants` (`[ObjectId]`), `content`, `versions` (`[versionSchema]`), `status` (`'active' \| 'completed'`), `completedAt`, `completedBy` | Custom validator enforces `participants.length <= 3`; `versionSchema` stores `versionNumber`, `content`, `message`, `author`, `createdAt` |
| **Message** (`Message.js`) | `workspace` (`ref: 'Workspace'`), `sender` (`ref: 'User'`), `text` (max `2000` chars) | Indexed on `workspace`; timestamps enabled |

### Unified Error Response Format

All REST errors (`400`, `401`, `403`, `404`, `409`, `500`) conform to a single JSON structure via `validateMiddleware.js` and `errorMiddleware.js`:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    { "field": "email", "message": "Valid email is required" }
  ]
}
```

### Complete REST API Endpoints

Protected routes require `Authorization: Bearer <jwt_token>`.

#### System & Auth (`/api/health`, `/api/auth`)

| Method | Path | Auth | Request Query / Body | Response Summary |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | No | — | `200` `{ success: true, status: "ok", mongoConnected, redisFallback }` |
| `POST` | `/api/auth/register` | No | Body: `{ name, email, password (min 6), bio? }` | `201` `{ success: true, token, user }`; `409` on duplicate email |
| `POST` | `/api/auth/login` | No | Body: `{ email, password }` | `200` `{ success: true, token, user }`; `401` on bad credentials |
| `POST` | `/api/auth/logout` | Yes | — | `200` `{ success: true, message }`; blacklists `jti` & raw token |
| `GET` | `/api/auth/me` | Yes | — | `200` `{ success: true, user }` |
| `PUT` | `/api/auth/profile` | Yes | Body: `{ name?, bio? }` | `200` `{ success: true, user }` |
| `GET` | `/api/auth/users` | Yes | Query: `q?` (matches `name` or `email`) | `200` `{ success: true, users }` (max 20, excludes caller) |

#### Skills (`/api/skills`)

| Method | Path | Auth | Request Query / Body | Response Summary |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/skills` | No | Query: `q?`, `category?`, `type?`, `proficiency?`, `userId?` | `200` `{ success: true, skills }` with populated `user` |
| `GET` | `/api/skills/my` | Yes | — | `200` `{ success: true, skills }` owned by caller |
| `POST` | `/api/skills` | Yes | Body: `{ title, category, type, proficiency, description? }` | `201` `{ success: true, skill }` |
| `PUT` | `/api/skills/:id` | Yes (owner) | Body: `{ title?, category?, type?, proficiency?, description? }` | `200` `{ success: true, skill }`; `403` if not owner |
| `DELETE` | `/api/skills/:id` | Yes (owner) | — | `200` `{ success: true, message }`; `403` if not owner |

#### Matching & Exchanges (`/api/exchanges`)

| Method | Path | Auth | Request Query / Body | Response Summary |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/exchanges/matches` | Yes | — | `200` `{ success: true, matches }` sorted by `isMutual`, `matchScore`, `reputationPoints` |
| `GET` | `/api/exchanges` | Yes | — | `200` `{ success: true, incoming, outgoing }` |
| `POST` | `/api/exchanges` | Yes | Body: `{ recipientId` (or `recipient`), `offeredSkillId?`, `requestedSkillId?`, `message?` `}` | `201` `{ success: true, exchange }` (`400` if self-targeted) |
| `PUT` | `/api/exchanges/:id/accept` | Yes (recipient) | — | `200` `{ success: true, exchange, workspace }`; auto-creates active `Workspace` |
| `PUT` | `/api/exchanges/:id/reject` | Yes (recipient) | — | `200` `{ success: true, exchange }` (`status: "rejected"`) |

#### Collaborative Workspaces (`/api/workspaces`)

| Method | Path | Auth | Request Query / Body | Response Summary |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/workspaces` | Yes | — | `200` `{ success: true, workspaces }` for caller |
| `GET` | `/api/workspaces/:id` | Yes (participant) | — | `200` `{ success: true, workspace, messages }` |
| `PUT` | `/api/workspaces/:id/content` | Yes (participant) | Body: `{ content }` | `200` `{ success: true, workspace }`; emits `workspace_edited` |
| `POST` | `/api/workspaces/:id/versions` | Yes (participant) | Body: `{ message, content? }` | `201` `{ success: true, version, workspace }`; emits `version_updated` |
| `POST` | `/api/workspaces/:id/versions/:versionId/restore` | Yes (participant) | — | `200` `{ success: true, message, restoredVersion, workspace }`; emits `version_updated` & `workspace_edited` |
| `POST` | `/api/workspaces/:id/invite` | Yes (participant) | Body: `{ userId }` or `{ email }` | `200` `{ success: true, message, invitedUser, workspace }`; max 3 cap; emits `member_invited` |
| `POST` | `/api/workspaces/:id/complete` | Yes (participant) | — | `200` `{ success: true, message, pointsAwarded: 50, workspace }`; awards `+50` pts once; emits `workspace_completed` |
| `POST` | `/api/workspaces/:id/messages` | Yes (participant) | Body: `{ text }` | `201` `{ success: true, message }`; persists & emits `receive_message` |

### Complete Socket.io Events

Handshake authentication uses `socket.handshake.auth.token` (or `Authorization: Bearer <token>`), verifying both JWT signature and Redis/fallback blacklist status.

#### Client -> Server

| Event | Payload | Behavior & Ack |
| :--- | :--- | :--- |
| `join_workspace` | `{ workspaceId }` (or string) | Verifies participant membership; joins `workspace:<workspaceId>`; `ack({ success, room \| message })` |
| `leave_workspace` | `{ workspaceId }` (or string) | Leaves `workspace:<workspaceId>` |
| `send_message` | `{ workspaceId, text }` | Verifies participant, saves `Message` to MongoDB, emits `receive_message` to room; `ack({ success, message })` |
| `workspace_edit` | `{ workspaceId, content }` | Verifies participant and broadcasts `workspace_edited` to other sockets in the room |

#### Server -> Client

| Event | Trigger | Payload |
| :--- | :--- | :--- |
| `receive_message` | Socket `send_message` or REST `POST /api/workspaces/:id/messages` | Populated `Message` (`_id`, `workspace`, `sender`, `text`, `createdAt`) |
| `workspace_edited` | Socket `workspace_edit`, REST `PUT /content`, or `POST .../restore` | `{ workspaceId, content, editor: { _id, name }, updatedAt }` |
| `version_updated` | `POST /api/workspaces/:id/versions` or `POST .../restore` | `{ workspaceId, action: "created" \| "restored", version, workspace, restoredBy? }` |
| `member_invited` | `POST /api/workspaces/:id/invite` | `{ workspaceId, invitedUser, invitedBy: { _id, name }, participants, workspace }` |
| `workspace_completed` | `POST /api/workspaces/:id/complete` | `{ workspaceId, completedBy: { _id, name }, pointsAwarded: 50, workspace }` |

---

## 4. Setup & Installation Instructions

### Prerequisites
- **Node.js** v18+ (provides native `fetch` and `WebSocket` used by `testApi.js`)
- **MongoDB** running locally (`127.0.0.1:27017`) or a MongoDB Atlas connection string
- **Redis** (optional) running on `127.0.0.1:6379`

### Environment Variables

#### Server (`server/.env.example`)

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/skill-connect
JWT_SECRET=your_super_secret_jwt_key
REDIS_URL=redis://127.0.0.1:6379
CLIENT_URL=http://localhost:5173
```

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `5000` | Express & Socket.io server port |
| `MONGO_URI` | Yes | `mongodb://127.0.0.1:27017/skill-connect` | MongoDB connection URI |
| `JWT_SECRET` | Yes (prod) | `your_super_secret_jwt_key` | HMAC secret for signing 7-day JWTs |
| `REDIS_URL` | No | `redis://127.0.0.1:6379` | Redis URI for JWT blacklisting |
| `CLIENT_URL` | No | `http://localhost:5173` | Allowed CORS origin for REST & Socket.io |

#### Client (`client/.env.example`)

```env
VITE_API_URL=http://localhost:5000/api
```

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `VITE_API_URL` | No | `http://localhost:5000/api` | Base URL for Axios REST calls; Socket.io base URL strips `/api` |

### Redis & Graceful In-Memory Fallback
`server/config/redis.js` connects using `ioredis` with `lazyConnect: true`, `connectTimeout: 2000`, `maxRetriesPerRequest: 1`, and `enableOfflineQueue: false`. When Redis is unreachable or disconnects, the server logs a single warning and switches to an in-memory `Map` with `.unref()` TTL cleanup timers for `blacklist:jti:<jti>` and `blacklist:token:<token>` keys. Call `GET /api/health` to confirm `"redisFallback": true | false`.

### Installation Steps

1. **Install backend dependencies & configure `.env`**:
   ```bash
   cd server
   npm install
   cp .env.example .env    # PowerShell: Copy-Item .env.example .env
   ```

2. **Install frontend dependencies & configure `.env`**:
   ```bash
   cd ../client
   npm install
   cp .env.example .env    # PowerShell: Copy-Item .env.example .env
   ```

---

## 5. Instructions to Run the Application

### 1. Start the Backend Server
Ensure MongoDB is running at `MONGO_URI` (and optionally Redis at `REDIS_URL`), then:

```bash
cd server
npm run dev      # Watch mode: node --watch server.js
# or
npm start        # Standard mode: node server.js
```

Health check:
```bash
curl http://localhost:5000/api/health
# {"success":true,"status":"ok","mongoConnected":true,"redisFallback":true}
```

### 2. Start or Build the Frontend Client

```bash
cd client
npm run dev      # Vite dev server at http://localhost:5173
```

To build and preview the production bundle (verified cleanly with Vite `v6.4.6` in `3.78s` across `1687` modules):
```bash
cd client
npm run build
npm run preview
```

### 3. Run the Automated End-to-End Verification Suite (`testApi.js`)

**Option A — Against a running backend & MongoDB** (verified **25/25 checks passing** against local MongoDB):
```bash
cd server
node scripts/testApi.js
```

Optional target overrides:
```bash
API_BASE_URL=http://localhost:5000/api SOCKET_URL=http://localhost:5000 node scripts/testApi.js
```

**Option B — Self-contained `--in-memory` mode** (spawns an ephemeral `MongoMemoryServer` and `server.js` on a free port with Redis fallback enabled):
```bash
cd server
node scripts/testApi.js --in-memory
```

> Note: `--in-memory` executes the cached `mongodb-memory-server` `mongod` binary; if a Windows Application Control policy blocks binaries under `.cache`, run Option A against a permitted local or Atlas `MONGO_URI`.

---

## 6. Screenshots & Short Demonstration

### Short End-to-End Walkthrough
1. **Sign In / Registration (`/login`, `/register`)**: Alice and Bob register accounts and receive 7-day JWTs; logging out blacklists the active JWT across REST and Socket.io.
2. **Profile & Skill Listing (`/profile`)**: Alice lists **React Frontend** (`offer`, `Advanced`) and **Python ML** (`want`, `Beginner`); Bob lists **Python ML** (`offer`, `Expert`) and **React Frontend** (`want`, `Intermediate`).
3. **Explore & Discovery (`/explore`)**: Users browse all community skills with real-time keyword search and category, type, and proficiency filters.
4. **Automated Skill Matching (`/matches`)**: Skill Connect detects a **Mutual Match** between Alice and Bob and lets Alice send a one-click exchange request (`POST /api/exchanges`).
5. **Dashboard & Auto-Workspace Creation (`/dashboard`)**: Bob accepts Alice's incoming request (`PUT /api/exchanges/:id/accept`), automatically creating the **Python ML <-> React Frontend** workspace.
6. **Real-Time Workspace & Reputation (`/workspace/:id`)**: Peers collaborate via live text sync, commit numbered version snapshots (`History (1)`), send persistent Socket.io chat messages, optionally invite a 3rd peer (up to 3 participants), and click **Mark Exchange Completed** to award **`+50` reputation points** to every participant.

### Application Screenshots

#### 1. Sign In (`docs/screenshots/login.png`)
Clean centered authentication card with accessible labeled inputs and bottom-right non-occluding toast feedback (shown here confirming JWT logout).

![Skill Connect Login Page](docs/screenshots/login.png)

#### 2. Profile & Skill Management (`docs/screenshots/profile.png`)
Profile settings paired with the live Reputation Score card (`50 pts`) and offered/wanted skill management cards with Edit and Delete actions.

![Skill Connect Profile Page](docs/screenshots/profile.png)

#### 3. Explore Skills (`docs/screenshots/explore.png`)
Community skill directory with search bar, category/type/proficiency dropdown filters, and one-click **Request Exchange** actions on peer listings.

![Skill Connect Explore Skills Page](docs/screenshots/explore.png)

#### 4. Automated Skill Matches (`docs/screenshots/matches.png`)
Rule-based matching engine highlighting **Mutual** matches (`They Offer` vs. `They Want`) and peer reputation scores for instant exchange requests.

![Skill Connect Matches Page](docs/screenshots/matches.png)

#### 5. Dashboard (`docs/screenshots/dashboard.png`)
Overview of reputation points, active/completed workspaces, and tabbed incoming/outgoing exchange requests with direct links into each workspace.

![Skill Connect Dashboard Page](docs/screenshots/dashboard.png)

#### 6. Real-Time Collaborative Workspace (`docs/screenshots/workspace.png`)
Side-by-side collaborative Markdown/code editor (`Save Draft`, `Commit Version`, `History (1)`), live Socket.io `Workspace Chat`, participant reputation badges (`2/3`), and completed `+50 Reputation Pts Earned` status banner.

![Skill Connect Collaborative Workspace Page](docs/screenshots/workspace.png)

---

## 7. AI Development Experience — Using Code0

Using **Code0** as an engineering co-pilot transformed Skill Connect from a multi-file full-stack specification into a cohesive, verified application in a fraction of the usual build time:

- **End-to-End Architectural Consistency**: Code0 scaffolded the Mongoose schemas, Express controllers/validators, Axios interceptors, and Socket.io event handlers against one shared API contract, eliminating common mismatches between frontend payloads and backend routes.
- **Resilience Built In Early**: Rather than assuming external infrastructure would always be online, Code0 implemented non-blocking Redis fallback (`Map` + TTL timers) and chat REST fallbacks so local development and testing stay reliable even without Redis.
- **Fast Root-Cause Debugging**: When static verification and live browser testing surfaced edge cases—such as a mismatched skill ID field in `Matches.jsx`, duplicate completion toasts across REST + Socket.io, and sticky Navbar z-index/overflow issues—Code0 traced the exact lines across files and applied surgical fixes without regressing existing behavior.
- **Human-in-the-Loop Engineering Rigor**: Every generated route, schema constraint, and UI fix was backed by syntax checks, a 25-assertion API/Socket.io suite, Vite production builds, and live Chromium E2E testing with screenshot inspection.

---

## 8. Specific Tasks Where Code0 Was Used During Development

1. **Backend MVC Architecture & Resilient Redis JWT Blacklist (`server/`)**
   - Built the 5 Mongoose models (`User`, `Skill`, `ExchangeRequest`, `Workspace`, `Message`), Express routes with `express-validator`, unified error middleware (`{ success: false, message, errors }`), and `server/config/redis.js` providing automatic `Map`/TTL fallback when Redis is unreachable.
2. **React/Vite/Tailwind Frontend, Axios Interceptors & Socket.io Context (`client/`)**
   - Implemented `AuthContext.jsx`, `SocketContext.jsx`, `ToastContext.jsx`, `api.js` (automatic Bearer token injection and `401` logout handling), and all 7 pages plus `WorkspaceEditor.jsx` and `ChatBox.jsx`.
3. **Automated E2E Test Suite (`server/scripts/testApi.js`) & `Matches.jsx` Contract Fix**
   - Authored the 25-check REST + Socket.io verification script (including `--in-memory` `MongoMemoryServer` support) and caught/fixed the `Matches.jsx` bug where `offeredSkill` referenced `matchedWantedSkills[0]?._id` instead of `match.myOfferedSkillsMatched?.[0]?._id`.
4. **Live Browser Audit & 5 Targeted UI/UX Polish Fixes (`client/`)**
   - Resolved toast occlusion (`ToastContainer.jsx` moved to `bottom-4 right-4 z-50`), responsive Navbar wrapping/clipping (`Navbar.jsx` `lg:` breakpoint + `App.jsx` `overflow-x-clip`), duplicate completion toast (`Workspace.jsx` `completedToastShownRef` + `completedBy` check), modal backdrop layering (`Navbar.jsx` `z-30` vs. `z-50` modals moved outside `space-y-*` containers in `Profile.jsx` and `ExploreSkills.jsx`), and form label accessibility (`htmlFor`/`id` bindings in `Login.jsx` and `Register.jsx`).
5. **Technical Documentation & Clean Repository Packaging**
   - Produced `README.md`, `.gitignore`, and this showcase `PROJECT_README.md`, cross-checking every endpoint, Socket.io event, environment variable, dependency version, and screenshot directly against the repository.

---

## 9. Known Limitations & Future Scope

1. **Text/Markdown Workspace Versioning vs. AWS S3 Binary Storage**
   - *Limitation*: `Workspace.content` and `Workspace.versions` store plain text snapshots directly inside MongoDB documents (`versionSchema`).
   - *Future Scope*: Integrate AWS S3 (or S3-compatible object storage) with presigned URLs for uploading and versioning binary assets (PDFs, images, code archives) alongside delta-compressed document snapshots.

2. **Rule-Based Skill Matching vs. AI / Semantic Embeddings**
   - *Limitation*: `exchangeController.js` (`getMatches`) uses case-insensitive exact and substring matching on `Skill.title`, so abbreviations or related technologies (e.g., `"JS"` vs. `"JavaScript"`) do not automatically match.
   - *Future Scope*: Introduce vector embeddings and semantic similarity search (e.g., MongoDB Atlas Vector Search) with skill taxonomy normalization and proficiency weighting.

3. **Single-Node Socket.io & In-Memory Redis Fallback vs. Horizontal Scaling**
   - *Limitation*: Socket.io uses the default single-process in-memory room adapter, and `server/config/redis.js` falls back to a process-local `Map` when Redis is offline; state is not shared across multiple Node.js instances.
   - *Future Scope*: Require managed Redis in production and attach `@socket.io/redis-adapter` so rooms, broadcasts, and JWT blacklists synchronize across horizontally scaled API nodes.

4. **Last-Write-Wins Live Sync vs. CRDT / Operational Transformation**
   - *Limitation*: `workspace_edit` broadcasts the full `content` string on a `250ms` debounce, meaning simultaneous edits by multiple users can overwrite each other.
   - *Future Scope*: Adopt a CRDT engine (such as Yjs) or Operational Transformation with multi-cursor presence indicators for conflict-free character-level editing.

5. **Security & Production Hardening**
   - *Limitation*: JWTs use a 7-day lifetime without refresh-token rotation, email verification, password reset flows, or route-level rate limiting.
   - *Future Scope*: Add short-lived access tokens with refresh-token rotation, `express-rate-limit` on auth/invite endpoints, email verification, and CI/CD Jest/Playwright test pipelines.
