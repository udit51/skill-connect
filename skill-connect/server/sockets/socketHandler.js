const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Workspace = require('../models/Workspace');
const Message = require('../models/Message');
const { isTokenBlacklisted } = require('../config/redis');

const roomName = (workspaceId) => `workspace:${workspaceId}`;

const isParticipant = (workspace, userId) =>
  workspace &&
  workspace.participants.some((p) => p.toString() === userId.toString());

const initSocket = (httpServer, app) => {
  const allowedOrigin = process.env.CLIENT_URL || 'http://localhost:5173';

  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigin,
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
      credentials: true,
    },
  });

  if (app) {
    app.set('io', io);
  }

  io.use(async (socket, next) => {
    try {
      const authToken = socket.handshake.auth?.token;
      const headerToken = socket.handshake.headers?.authorization?.startsWith(
        'Bearer '
      )
        ? socket.handshake.headers.authorization.split(' ')[1]
        : null;

      const token = authToken || headerToken;
      if (!token) {
        return next(new Error('Authentication error: token required'));
      }

      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET || 'your_super_secret_jwt_key'
      );

      const blacklisted = await isTokenBlacklisted({
        token,
        jti: decoded.jti,
      });
      if (blacklisted) {
        return next(new Error('Authentication error: token revoked'));
      }

      const user = await User.findById(decoded.id).select('-password');
      if (!user) {
        return next(new Error('Authentication error: user not found'));
      }

      socket.user = user;
      next();
    } catch (err) {
      next(new Error(`Authentication error: ${err.message}`));
    }
  });

  io.on('connection', (socket) => {
    socket.on('join_workspace', async (payload, ack) => {
      try {
        const workspaceId =
          typeof payload === 'string' ? payload : payload?.workspaceId;
        if (!workspaceId) {
          if (typeof ack === 'function') {
            ack({ success: false, message: 'workspaceId is required' });
          }
          return;
        }

        const workspace = await Workspace.findById(workspaceId).select(
          'participants'
        );
        if (!isParticipant(workspace, socket.user._id)) {
          if (typeof ack === 'function') {
            ack({ success: false, message: 'Not authorized for this workspace' });
          }
          return;
        }

        await socket.join(roomName(workspaceId));
        if (typeof ack === 'function') {
          ack({ success: true, room: roomName(workspaceId) });
        }
      } catch (error) {
        if (typeof ack === 'function') {
          ack({ success: false, message: error.message });
        }
      }
    });

    socket.on('leave_workspace', async (payload) => {
      const workspaceId =
        typeof payload === 'string' ? payload : payload?.workspaceId;
      if (workspaceId) {
        await socket.leave(roomName(workspaceId));
      }
    });

    socket.on('send_message', async (payload, ack) => {
      try {
        const { workspaceId, text } = payload || {};
        if (!workspaceId || typeof text !== 'string' || !text.trim()) {
          if (typeof ack === 'function') {
            ack({ success: false, message: 'workspaceId and text are required' });
          }
          return;
        }

        const workspace = await Workspace.findById(workspaceId).select(
          'participants'
        );
        if (!isParticipant(workspace, socket.user._id)) {
          if (typeof ack === 'function') {
            ack({ success: false, message: 'Not authorized for this workspace' });
          }
          return;
        }

        const message = await Message.create({
          workspace: workspaceId,
          sender: socket.user._id,
          text: text.trim(),
        });

        await message.populate('sender', 'name email reputationPoints');

        io.to(roomName(workspaceId)).emit('receive_message', message);

        if (typeof ack === 'function') {
          ack({ success: true, message });
        }
      } catch (error) {
        if (typeof ack === 'function') {
          ack({ success: false, message: error.message });
        }
      }
    });

    socket.on('workspace_edit', async (payload) => {
      try {
        const { workspaceId, content } = payload || {};
        if (!workspaceId || typeof content !== 'string') return;

        const workspace = await Workspace.findById(workspaceId).select(
          'participants'
        );
        if (!isParticipant(workspace, socket.user._id)) return;

        socket.to(roomName(workspaceId)).emit('workspace_edited', {
          workspaceId,
          content,
          editor: {
            _id: socket.user._id,
            name: socket.user.name,
          },
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // Ignore malformed transient edit events
      }
    });
  });

  return io;
};

const emitToWorkspace = (app, workspaceId, event, payload) => {
  const io = app && typeof app.get === 'function' ? app.get('io') : null;
  if (io && workspaceId) {
    io.to(roomName(workspaceId.toString())).emit(event, payload);
  }
};

module.exports = {
  initSocket,
  emitToWorkspace,
};
