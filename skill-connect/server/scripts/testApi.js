/**
 * End-to-End API & Socket.io Verification Script for Skill Connect
 *
 * Usage:
 *   node scripts/testApi.js               # Against running server & MONGO_URI
 *   node scripts/testApi.js --in-memory   # Spins up ephemeral MongoMemoryServer + server.js
 *
 * Optional env vars:
 *   API_BASE_URL=http://localhost:5000/api
 *   SOCKET_URL=http://localhost:5000
 */

const assert = require('assert');
const path = require('path');
const fs = require('fs');
const net = require('net');
const { spawn } = require('child_process');

const USE_IN_MEMORY = process.argv.includes('--in-memory');

let API_BASE_URL = (process.env.API_BASE_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
let SOCKET_URL = (
  process.env.SOCKET_URL || API_BASE_URL.replace(/\/api\/?$/, '')
).replace(/\/+$/, '');

let passedCount = 0;
let failedCount = 0;

const logPass = (label) => {
  passedCount += 1;
  console.log(`  [PASS] ${label}`);
};

const logFail = (label, err) => {
  failedCount += 1;
  console.error(`  [FAIL] ${label}: ${err?.message || err}`);
};

const runCheck = async (label, fn) => {
  try {
    const result = await fn();
    logPass(label);
    return result;
  } catch (err) {
    logFail(label, err);
    throw err;
  }
};

const request = async (method, endpoint, { token, body } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  return { status: res.status, data };
};

const assertValidationShape = (res, expectedStatus = 400) => {
  assert.strictEqual(
    res.status,
    expectedStatus,
    `Expected status ${expectedStatus}, got ${res.status}: ${JSON.stringify(res.data)}`
  );
  assert.strictEqual(res.data?.success, false, 'Expected success: false');
  assert.strictEqual(typeof res.data?.message, 'string', 'Expected error message string');
  assert.ok(Array.isArray(res.data?.errors), 'Expected errors array');
};

const loadSocketIoClient = () => {
  const candidates = [
    'socket.io-client',
    path.resolve(__dirname, '..', 'node_modules', 'socket.io-client'),
    path.resolve(__dirname, '..', '..', 'client', 'node_modules', 'socket.io-client'),
  ];
  for (const candidate of candidates) {
    try {
      if (candidate.includes(path.sep) && !fs.existsSync(candidate)) continue;
      return require(candidate);
    } catch {
      // Try next path
    }
  }
  return null;
};

/**
 * Lightweight Engine.IO v4 + Socket.IO v4 WebSocket client fallback
 * used only if socket.io-client is not installed locally.
 */
const createFallbackSocket = (baseUrl, token) => {
  const wsBase = baseUrl.replace(/^http/i, 'ws');
  const wsUrl = `${wsBase}/socket.io/?EIO=4&transport=websocket`;
  const listeners = new Map();
  let connected = false;
  let ackCounter = 1;
  const pendingAcks = new Map();

  const emitLocal = (event, ...args) => {
    const cbs = listeners.get(event) || [];
    for (const cb of cbs) cb(...args);
  };

  const ws = new WebSocket(wsUrl);

  ws.addEventListener('message', (evt) => {
    const raw = String(evt.data);
    const eioType = raw[0];

    if (eioType === '0') {
      // Engine.IO OPEN -> send Socket.IO CONNECT with auth payload
      ws.send(`40${JSON.stringify({ token })}`);
      return;
    }
    if (eioType === '2') {
      // Engine.IO PING -> PONG
      ws.send('3');
      return;
    }
    if (eioType !== '4') return;

    const sioType = raw[1];
    const body = raw.slice(2);

    if (sioType === '0') {
      connected = true;
      emitLocal('connect');
    } else if (sioType === '4') {
      let errPayload = { message: 'Socket connection error' };
      try {
        errPayload = JSON.parse(body);
      } catch {
        // ignore
      }
      emitLocal('connect_error', new Error(errPayload.message || 'connect_error'));
    } else if (sioType === '2') {
      // EVENT: 42[ackId][event, ...args]
      const match = body.match(/^(\d+)?(\[[\s\S]*\])$/);
      if (!match) return;
      const arr = JSON.parse(match[2]);
      const [eventName, ...args] = arr;
      emitLocal(eventName, ...args);
    } else if (sioType === '3') {
      // ACK: 43<ackId>[...args]
      const match = body.match(/^(\d+)(\[[\s\S]*\])$/);
      if (!match) return;
      const ackId = Number(match[1]);
      const args = JSON.parse(match[2]);
      const cb = pendingAcks.get(ackId);
      if (cb) {
        pendingAcks.delete(ackId);
        cb(...args);
      }
    }
  });

  ws.addEventListener('error', (err) => {
    emitLocal('connect_error', err);
  });

  ws.addEventListener('close', () => {
    connected = false;
    emitLocal('disconnect');
  });

  return {
    get connected() {
      return connected;
    },
    on(event, cb) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(cb);
    },
    off(event, cb) {
      if (!listeners.has(event)) return;
      if (!cb) {
        listeners.delete(event);
        return;
      }
      listeners.set(
        event,
        listeners.get(event).filter((fn) => fn !== cb)
      );
    },
    emit(event, payload, ack) {
      let ackPrefix = '';
      if (typeof ack === 'function') {
        const id = ackCounter++;
        pendingAcks.set(id, ack);
        ackPrefix = String(id);
      }
      ws.send(`42${ackPrefix}${JSON.stringify([event, payload])}`);
    },
    disconnect() {
      try {
        ws.close();
      } catch {
        // ignore
      }
    },
  };
};

const connectSocket = (token, timeoutMs = 5000) => {
  const sio = loadSocketIoClient();
  const socket = sio
    ? sio.io(SOCKET_URL, {
        auth: { token },
        transports: ['websocket', 'polling'],
        reconnection: false,
      })
    : createFallbackSocket(SOCKET_URL, token);

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error('Socket connection timed out'));
    }, timeoutMs);

    socket.on('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });

    socket.on('connect_error', (err) => {
      clearTimeout(timer);
      socket.disconnect();
      reject(err instanceof Error ? err : new Error(String(err)));
    });
  });
};

const waitForSocketEvent = (socket, event, predicate = () => true, timeoutMs = 5000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for socket event "${event}"`));
    }, timeoutMs);

    const handler = (payload) => {
      try {
        if (!predicate(payload)) return;
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(payload);
      } catch (err) {
        clearTimeout(timer);
        socket.off(event, handler);
        reject(err);
      }
    };

    socket.on(event, handler);
  });

const emitWithAck = (socket, event, payload, timeoutMs = 5000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for ack on "${event}"`));
    }, timeoutMs);

    socket.emit(event, payload, (res) => {
      clearTimeout(timer);
      resolve(res);
    });
  });

const getFreePort = () =>
  new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });

const startInMemoryEnvironment = async () => {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  console.log('[In-Memory] Starting MongoMemoryServer...');
  const mongoServer = await MongoMemoryServer.create();
  const mongoUri = mongoServer.getUri('skill-connect');
  const port = await getFreePort();

  API_BASE_URL = `http://127.0.0.1:${port}/api`;
  SOCKET_URL = `http://127.0.0.1:${port}`;

  const serverDir = path.resolve(__dirname, '..');
  console.log(`[In-Memory] Spawning server.js on port ${port}...`);

  const serverChild = spawn(process.execPath, ['server.js'], {
    cwd: serverDir,
    env: {
      ...process.env,
      PORT: String(port),
      MONGO_URI: mongoUri,
      REDIS_URL: 'redis://127.0.0.1:6399',
      CLIENT_URL: 'http://localhost:5173',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise((resolve, reject) => {
    let settled = false;
    let logs = '';

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(`Timed out waiting for server.js to start.\nLogs:\n${logs}`));
      }
    }, 20000);

    const checkLine = (chunk) => {
      const text = chunk.toString();
      logs += text;
      if (!settled && text.includes(`listening on port ${port}`)) {
        settled = true;
        clearTimeout(timer);
        resolve();
      }
    };

    serverChild.stdout.on('data', checkLine);
    serverChild.stderr.on('data', checkLine);
    serverChild.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`server.js exited prematurely with code ${code}.\nLogs:\n${logs}`));
      }
    });
  });

  return {
    cleanup: async () => {
      if (serverChild && !serverChild.killed) {
        await new Promise((resolve) => {
          const killTimer = setTimeout(resolve, 3000);
          serverChild.once('exit', () => {
            clearTimeout(killTimer);
            resolve();
          });
          serverChild.kill();
        });
      }
      if (mongoServer) {
        await mongoServer.stop();
      }
    },
  };
};

const main = async () => {
  const runId = Date.now();
  const socketsToClose = [];
  let envCleanup = null;

  try {
    if (USE_IN_MEMORY) {
      const env = await startInMemoryEnvironment();
      envCleanup = env.cleanup;
    }

    console.log(`\n=== Skill Connect API & Socket.io Verification (runId=${runId}) ===`);
    console.log(`Mode: ${USE_IN_MEMORY ? 'in-memory (MongoMemoryServer + Redis fallback)' : 'external server'}`);
    console.log(`Target API: ${API_BASE_URL}`);
    console.log(`Target Socket: ${SOCKET_URL}\n`);
    // 1. Health & Error-shape checks
    console.log('1) Server Health & Error Shape Checks');
    await runCheck('GET /api/health returns ok and mongoConnected=true', async () => {
      const res = await request('GET', '/health');
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.data?.success, true);
      assert.strictEqual(res.data?.status, 'ok');
      assert.strictEqual(
        res.data?.mongoConnected,
        true,
        'MongoDB must be connected for end-to-end API tests'
      );
    });

    await runCheck('Unknown route returns 404 { success: false, message, errors }', async () => {
      const res = await request('GET', '/nonexistent-route-check');
      assertValidationShape(res, 404);
    });

    await runCheck('Invalid register payload returns 400 validation shape', async () => {
      const res = await request('POST', '/auth/register', {
        body: { name: '', email: 'not-an-email', password: '123' },
      });
      assertValidationShape(res, 400);
      assert.ok(res.data.errors.length >= 2, 'Expected multiple validation error entries');
    });

    // 2. Auth, JWT Blacklist Logout, Protected Routes & Profile
    console.log('\n2) Auth, Protected Routes & JWT Blacklist Flow');
    const aliceCreds = {
      name: 'Alice Tester',
      email: `alice.${runId}@example.com`,
      password: 'password123',
      bio: 'Frontend engineer learning TypeScript',
    };
    const bobCreds = {
      name: 'Bob Mentor',
      email: `bob.${runId}@example.com`,
      password: 'password123',
      bio: 'TypeScript architect learning React',
    };
    const charlieCreds = {
      name: 'Charlie Peer',
      email: `charlie.${runId}@example.com`,
      password: 'password123',
      bio: 'DevOps & Node.js enthusiast',
    };
    const daveCreds = {
      name: 'Dave Fourth',
      email: `dave.${runId}@example.com`,
      password: 'password123',
      bio: 'Extra user to test 3-participant workspace cap',
    };

    const aliceReg = await runCheck('POST /api/auth/register creates Alice with JWT', async () => {
      const res = await request('POST', '/auth/register', { body: aliceCreds });
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.data?.success, true);
      assert.ok(res.data?.token, 'Expected JWT token');
      assert.strictEqual(res.data?.user?.email, aliceCreds.email);
      assert.strictEqual(res.data?.user?.password, undefined, 'Password must not be returned');
      return res.data;
    });

    await runCheck('Duplicate email registration returns 409 error shape', async () => {
      const res = await request('POST', '/auth/register', { body: aliceCreds });
      assertValidationShape(res, 409);
    });

    const aliceLogin1 = await runCheck('POST /api/auth/login succeeds for Alice', async () => {
      const res = await request('POST', '/auth/login', {
        body: { email: aliceCreds.email, password: aliceCreds.password },
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.data?.success, true);
      assert.ok(res.data?.token);
      return res.data;
    });

    await runCheck('GET /api/auth/me works with valid token and fails without token', async () => {
      const noAuth = await request('GET', '/auth/me');
      assertValidationShape(noAuth, 401);

      const ok = await request('GET', '/auth/me', { token: aliceLogin1.token });
      assert.strictEqual(ok.status, 200);
      assert.strictEqual(ok.data?.user?.email, aliceCreds.email);
    });

    await runCheck('POST /api/auth/logout blacklists JWT and subsequent calls reject old token', async () => {
      const logoutRes = await request('POST', '/auth/logout', { token: aliceLogin1.token });
      assert.strictEqual(logoutRes.status, 200);
      assert.strictEqual(logoutRes.data?.success, true);

      const afterLogout = await request('GET', '/auth/me', { token: aliceLogin1.token });
      assertValidationShape(afterLogout, 401);

      // Also verify Socket.io rejects blacklisted token
      let socketRejected = false;
      try {
        const badSocket = await connectSocket(aliceLogin1.token, 3000);
        badSocket.disconnect();
      } catch {
        socketRejected = true;
      }
      assert.strictEqual(socketRejected, true, 'Expected Socket.io to reject blacklisted JWT');
    });

    // Re-login Alice & register Bob, Charlie, Dave
    const aliceAuth = await runCheck('Alice logs back in with fresh token', async () => {
      const res = await request('POST', '/auth/login', {
        body: { email: aliceCreds.email, password: aliceCreds.password },
      });
      assert.strictEqual(res.status, 200);
      return res.data;
    });

    const bobAuth = (await request('POST', '/auth/register', { body: bobCreds })).data;
    const charlieAuth = (await request('POST', '/auth/register', { body: charlieCreds })).data;
    const daveAuth = (await request('POST', '/auth/register', { body: daveCreds })).data;
    assert.ok(bobAuth?.token && charlieAuth?.token && daveAuth?.token, 'Expected tokens for Bob, Charlie, Dave');

    await runCheck('PUT /api/auth/profile & GET /api/auth/users?q= work', async () => {
      const upd = await request('PUT', '/auth/profile', {
        token: aliceAuth.token,
        body: { name: 'Alice Tester Updated', bio: 'Updated bio' },
      });
      assert.strictEqual(upd.status, 200);
      assert.strictEqual(upd.data?.user?.name, 'Alice Tester Updated');

      const search = await request('GET', `/auth/users?q=${encodeURIComponent(charlieCreds.email)}`, {
        token: aliceAuth.token,
      });
      assert.strictEqual(search.status, 200);
      assert.ok(
        search.data?.users?.some((u) => u.email === charlieCreds.email),
        'Expected Charlie in user search results'
      );
    });

    // 3. Skills CRUD & Search
    console.log('\n3) Skills CRUD & Filtering');
    await runCheck('POST /api/skills invalid payload returns 400 validation shape', async () => {
      const res = await request('POST', '/skills', {
        token: aliceAuth.token,
        body: { title: '', category: '', type: 'invalid', proficiency: 'Guru' },
      });
      assertValidationShape(res, 400);
    });

    const aliceOfferReact = await runCheck('Create skills for Alice, Bob, and Charlie', async () => {
      const aOffer = await request('POST', '/skills', {
        token: aliceAuth.token,
        body: {
          title: `React Hooks ${runId}`,
          category: 'Web Development',
          type: 'offer',
          proficiency: 'Expert',
          description: 'Deep dive into React state and custom hooks',
        },
      });
      assert.strictEqual(aOffer.status, 201);

      const aWant = await request('POST', '/skills', {
        token: aliceAuth.token,
        body: {
          title: `TypeScript Generics ${runId}`,
          category: 'Web Development',
          type: 'want',
          proficiency: 'Intermediate',
          description: 'Want to learn advanced TS types',
        },
      });
      assert.strictEqual(aWant.status, 201);

      const bOffer = await request('POST', '/skills', {
        token: bobAuth.token,
        body: {
          title: `TypeScript Generics ${runId}`,
          category: 'Web Development',
          type: 'offer',
          proficiency: 'Expert',
          description: 'Teaching type-level TypeScript',
        },
      });
      assert.strictEqual(bOffer.status, 201);

      const bWant = await request('POST', '/skills', {
        token: bobAuth.token,
        body: {
          title: `React Hooks ${runId}`,
          category: 'Web Development',
          type: 'want',
          proficiency: 'Beginner',
          description: 'Want to learn React patterns',
        },
      });
      assert.strictEqual(bWant.status, 201);

      return {
        aliceOffer: aOffer.data.skill,
        aliceWant: aWant.data.skill,
        bobOffer: bOffer.data.skill,
        bobWant: bWant.data.skill,
      };
    });

    await runCheck('GET /api/skills filters & GET /api/skills/my work', async () => {
      const searchRes = await request(
        'GET',
        `/skills?q=${encodeURIComponent(String(runId))}&type=offer&proficiency=Expert`
      );
      assert.strictEqual(searchRes.status, 200);
      assert.strictEqual(searchRes.data?.skills?.length, 2);

      const myRes = await request('GET', '/skills/my', { token: aliceAuth.token });
      assert.strictEqual(myRes.status, 200);
      assert.strictEqual(myRes.data?.skills?.length, 2);
    });

    await runCheck('PUT/DELETE /api/skills/:id enforces ownership and updates/deletes cleanly', async () => {
      // Create temporary skill to test update + delete
      const temp = await request('POST', '/skills', {
        token: aliceAuth.token,
        body: {
          title: 'Temp Skill',
          category: 'Other',
          type: 'offer',
          proficiency: 'Beginner',
        },
      });
      assert.strictEqual(temp.status, 201);
      const tempId = temp.data.skill._id;

      // Bob cannot edit Alice's skill
      const forbiddenEdit = await request('PUT', `/skills/${tempId}`, {
        token: bobAuth.token,
        body: { title: 'Hacked Title' },
      });
      assertValidationShape(forbiddenEdit, 403);

      // Alice updates it
      const updated = await request('PUT', `/skills/${tempId}`, {
        token: aliceAuth.token,
        body: { title: 'Temp Skill Updated', proficiency: 'Advanced' },
      });
      assert.strictEqual(updated.status, 200);
      assert.strictEqual(updated.data.skill.title, 'Temp Skill Updated');

      // Alice deletes it
      const deleted = await request('DELETE', `/skills/${tempId}`, { token: aliceAuth.token });
      assert.strictEqual(deleted.status, 200);
    });

    // 4. Skill Matching & Exchange Flow
    console.log('\n4) Automated Skill Matching & Exchange Requests');
    await runCheck('GET /api/exchanges/matches finds mutual match between Alice and Bob', async () => {
      const res = await request('GET', '/exchanges/matches', { token: aliceAuth.token });
      assert.strictEqual(res.status, 200);
      const bobMatch = res.data?.matches?.find(
        (m) => String(m.user?._id) === String(bobAuth.user._id)
      );
      assert.ok(bobMatch, 'Expected Bob in Alice automated matches');
      assert.strictEqual(bobMatch.isMutual, true, 'Expected mutual match flag');
      assert.ok(bobMatch.matchedOfferedSkills.length >= 1);
      assert.ok(bobMatch.matchedWantedSkills.length >= 1);
    });

    await runCheck('Reject exchange flow works for recipient', async () => {
      const reqRes = await request('POST', '/exchanges', {
        token: aliceAuth.token,
        body: {
          recipientId: charlieAuth.user._id,
          message: 'Test request to be rejected',
        },
      });
      assert.strictEqual(reqRes.status, 201);
      const exId = reqRes.data.exchange._id;

      const rejRes = await request('PUT', `/exchanges/${exId}/reject`, {
        token: charlieAuth.token,
      });
      assert.strictEqual(rejRes.status, 200);
      assert.strictEqual(rejRes.data.exchange.status, 'rejected');
    });

    const { exchange, workspace } = await runCheck(
      'Send exchange request -> recipient accepts -> Workspace auto-created',
      async () => {
        const createRes = await request('POST', '/exchanges', {
          token: aliceAuth.token,
          body: {
            recipientId: bobAuth.user._id,
            offeredSkillId: aliceOfferReact.aliceOffer._id,
            requestedSkillId: aliceOfferReact.bobOffer._id,
            message: 'Let us exchange React and TypeScript!',
          },
        });
        assert.strictEqual(createRes.status, 201);
        const exId = createRes.data.exchange._id;

        // Sender cannot accept own request
        const selfAccept = await request('PUT', `/exchanges/${exId}/accept`, {
          token: aliceAuth.token,
        });
        assertValidationShape(selfAccept, 403);

        // Recipient accepts -> creates workspace
        const acceptRes = await request('PUT', `/exchanges/${exId}/accept`, {
          token: bobAuth.token,
        });
        assert.strictEqual(acceptRes.status, 200);
        assert.strictEqual(acceptRes.data.exchange.status, 'accepted');
        assert.ok(acceptRes.data.workspace?._id, 'Expected auto-created workspace');
        assert.strictEqual(acceptRes.data.workspace.participants.length, 2);

        return { exchange: acceptRes.data.exchange, workspace: acceptRes.data.workspace };
      }
    );

    const workspaceId = workspace._id;

    // 5. Socket.io Real-time Connection & Workspace Collaboration
    console.log('\n5) Workspace Real-time Socket.io, Versioning, 3rd User Invite & Completion');
    const aliceSocket = await runCheck('Socket.io authenticates Alice & joins workspace room', async () => {
      const sock = await connectSocket(aliceAuth.token);
      socketsToClose.push(sock);
      const ack = await emitWithAck(sock, 'join_workspace', { workspaceId });
      assert.strictEqual(ack?.success, true, `join_workspace failed: ${JSON.stringify(ack)}`);
      return sock;
    });

    const bobSocket = await runCheck('Socket.io authenticates Bob & joins workspace room', async () => {
      const sock = await connectSocket(bobAuth.token);
      socketsToClose.push(sock);
      const ack = await emitWithAck(sock, 'join_workspace', { workspaceId });
      assert.strictEqual(ack?.success, true, `join_workspace failed: ${JSON.stringify(ack)}`);
      return sock;
    });

    await runCheck('Non-participant (Charlie) is blocked from workspace REST and Socket', async () => {
      const res = await request('GET', `/workspaces/${workspaceId}`, {
        token: charlieAuth.token,
      });
      assertValidationShape(res, 403);

      const charlieSock = await connectSocket(charlieAuth.token);
      socketsToClose.push(charlieSock);
      const joinAck = await emitWithAck(charlieSock, 'join_workspace', { workspaceId });
      assert.strictEqual(joinAck?.success, false);
      charlieSock.disconnect();
    });

    await runCheck('Invite 3rd user (Charlie) emits member_invited & enforces max 3 limit', async () => {
      const eventPromise = waitForSocketEvent(
        bobSocket,
        'member_invited',
        (p) => String(p?.workspaceId) === String(workspaceId)
      );

      const inviteRes = await request('POST', `/workspaces/${workspaceId}/invite`, {
        token: aliceAuth.token,
        body: { email: charlieCreds.email },
      });
      assert.strictEqual(inviteRes.status, 200);
      assert.strictEqual(inviteRes.data.workspace.participants.length, 3);

      const invitedEvent = await eventPromise;
      assert.strictEqual(invitedEvent.participants.length, 3);

      // 4th user invite must be rejected (max 3)
      const fourthInvite = await request('POST', `/workspaces/${workspaceId}/invite`, {
        token: aliceAuth.token,
        body: { userId: daveAuth.user._id },
      });
      assertValidationShape(fourthInvite, 400);
    });

    await runCheck('Live workspace_edit & draft save broadcast workspace_edited', async () => {
      const liveEditPromise = waitForSocketEvent(
        bobSocket,
        'workspace_edited',
        (p) => p?.content === 'Live collaborative typing test'
      );
      aliceSocket.emit('workspace_edit', {
        workspaceId,
        content: 'Live collaborative typing test',
      });
      const livePayload = await liveEditPromise;
      assert.strictEqual(livePayload.content, 'Live collaborative typing test');

      const draftPromise = waitForSocketEvent(
        bobSocket,
        'workspace_edited',
        (p) => p?.content === 'Draft content v0'
      );
      const draftRes = await request('PUT', `/workspaces/${workspaceId}/content`, {
        token: aliceAuth.token,
        body: { content: 'Draft content v0' },
      });
      assert.strictEqual(draftRes.status, 200);
      await draftPromise;
    });

    await runCheck('Commit multiple versions (v1, v2) & restore v1 emits version_updated', async () => {
      const v1EventPromise = waitForSocketEvent(
        bobSocket,
        'version_updated',
        (p) => p?.action === 'created' && p?.version?.versionNumber === 1
      );
      const v1Res = await request('POST', `/workspaces/${workspaceId}/versions`, {
        token: aliceAuth.token,
        body: { content: 'Version 1 snapshot content', message: 'Initial milestone v1' },
      });
      assert.strictEqual(v1Res.status, 201);
      const v1Id = v1Res.data.version._id;
      await v1EventPromise;

      const v2EventPromise = waitForSocketEvent(
        bobSocket,
        'version_updated',
        (p) => p?.action === 'created' && p?.version?.versionNumber === 2
      );
      const v2Res = await request('POST', `/workspaces/${workspaceId}/versions`, {
        token: bobAuth.token,
        body: { content: 'Version 2 experimental changes', message: 'Experimental v2' },
      });
      assert.strictEqual(v2Res.status, 201);
      assert.strictEqual(v2Res.data.version.versionNumber, 2);
      await v2EventPromise;

      // Restore v1
      const restoreEventPromise = waitForSocketEvent(
        bobSocket,
        'version_updated',
        (p) => p?.action === 'restored' && p?.workspace?.content === 'Version 1 snapshot content'
      );
      const restoreRes = await request(
        'POST',
        `/workspaces/${workspaceId}/versions/${v1Id}/restore`,
        { token: aliceAuth.token }
      );
      assert.strictEqual(restoreRes.status, 200);
      assert.strictEqual(restoreRes.data.workspace.content, 'Version 1 snapshot content');
      await restoreEventPromise;
    });

    await runCheck('Real-time Socket.io chat message broadcasts & persists in MongoDB', async () => {
      const chatText = `Hello Bob & Charlie! Real-time check ${runId}`;
      const recvPromise = waitForSocketEvent(
        bobSocket,
        'receive_message',
        (m) => m?.text === chatText
      );

      const ack = await emitWithAck(aliceSocket, 'send_message', {
        workspaceId,
        text: chatText,
      });
      assert.strictEqual(ack?.success, true, `send_message failed: ${JSON.stringify(ack)}`);

      const receivedMsg = await recvPromise;
      assert.strictEqual(receivedMsg.text, chatText);

      // Verify persisted in GET /api/workspaces/:id
      const wsRes = await request('GET', `/workspaces/${workspaceId}`, {
        token: charlieAuth.token,
      });
      assert.strictEqual(wsRes.status, 200);
      assert.ok(
        wsRes.data.messages.some((m) => m.text === chatText),
        'Expected Socket.io chat message to be persisted in MongoDB'
      );
    });

    await runCheck('Mark workspace completed awards +50 reputationPoints to all 3 participants once', async () => {
      const completeEventPromise = waitForSocketEvent(
        bobSocket,
        'workspace_completed',
        (p) => String(p?.workspaceId) === String(workspaceId) && p?.pointsAwarded === 50
      );

      const completeRes = await request('POST', `/workspaces/${workspaceId}/complete`, {
        token: aliceAuth.token,
      });
      assert.strictEqual(completeRes.status, 200);
      assert.strictEqual(completeRes.data.workspace.status, 'completed');
      assert.strictEqual(completeRes.data.pointsAwarded, 50);
      await completeEventPromise;

      // Completing a second time must fail with 400
      const secondComplete = await request('POST', `/workspaces/${workspaceId}/complete`, {
        token: bobAuth.token,
      });
      assertValidationShape(secondComplete, 400);

      // Verify +50 reputation points for Alice, Bob, and Charlie
      const [aMe, bMe, cMe] = await Promise.all([
        request('GET', '/auth/me', { token: aliceAuth.token }),
        request('GET', '/auth/me', { token: bobAuth.token }),
        request('GET', '/auth/me', { token: charlieAuth.token }),
      ]);
      assert.strictEqual(aMe.data.user.reputationPoints, 50, 'Alice reputation should be 50');
      assert.strictEqual(bMe.data.user.reputationPoints, 50, 'Bob reputation should be 50');
      assert.strictEqual(cMe.data.user.reputationPoints, 50, 'Charlie reputation should be 50');
    });

    console.log(`\n=== ALL CHECKS PASSED (${passedCount} passed, ${failedCount} failed) ===\n`);
    process.exitCode = 0;
  } catch (err) {
    console.error(`\n=== VERIFICATION ABORTED (${passedCount} passed, ${failedCount} failed) ===`);
    if (err?.stack) {
      console.error(err.stack);
    }
    process.exitCode = 1;
  } finally {
    for (const sock of socketsToClose) {
      try {
        sock.disconnect();
      } catch {
        // ignore
      }
    }
    if (envCleanup) {
      await envCleanup();
    }
  }
};

main();
