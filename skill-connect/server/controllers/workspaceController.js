const Workspace = require('../models/Workspace');
const User = require('../models/User');
const Message = require('../models/Message');
const { emitToWorkspace } = require('../sockets/socketHandler');

const COMPLETION_REPUTATION_BONUS = 50;

const populateWorkspace = (query) =>
  query
    .populate('participants', 'name email bio reputationPoints')
    .populate('versions.author', 'name email reputationPoints')
    .populate('completedBy', 'name email');

const isParticipant = (workspace, userId) =>
  workspace.participants.some(
    (p) => (p._id ? p._id.toString() : p.toString()) === userId.toString()
  );

const loadWorkspaceForParticipant = async (workspaceId, userId, res) => {
  const workspace = await populateWorkspace(Workspace.findById(workspaceId));
  if (!workspace) {
    res.status(404).json({
      success: false,
      message: 'Workspace not found',
      errors: [],
    });
    return null;
  }

  if (!isParticipant(workspace, userId)) {
    res.status(403).json({
      success: false,
      message: 'Not authorized to access this workspace',
      errors: [],
    });
    return null;
  }

  return workspace;
};

const getWorkspaces = async (req, res, next) => {
  try {
    const workspaces = await populateWorkspace(
      Workspace.find({ participants: req.user._id }).sort({ updatedAt: -1 })
    );

    return res.status(200).json({
      success: true,
      workspaces,
    });
  } catch (error) {
    next(error);
  }
};

const getWorkspaceById = async (req, res, next) => {
  try {
    const workspace = await loadWorkspaceForParticipant(
      req.params.id,
      req.user._id,
      res
    );
    if (!workspace) return;

    const messages = await Message.find({ workspace: workspace._id })
      .populate('sender', 'name email reputationPoints')
      .sort({ createdAt: 1 });

    return res.status(200).json({
      success: true,
      workspace,
      messages,
    });
  } catch (error) {
    next(error);
  }
};

const updateWorkspaceContent = async (req, res, next) => {
  try {
    const workspace = await loadWorkspaceForParticipant(
      req.params.id,
      req.user._id,
      res
    );
    if (!workspace) return;

    workspace.content = typeof req.body.content === 'string' ? req.body.content : '';
    await workspace.save();

    const updated = await populateWorkspace(Workspace.findById(workspace._id));

    emitToWorkspace(req.app, workspace._id, 'workspace_edited', {
      workspaceId: workspace._id.toString(),
      content: updated.content,
      editor: {
        _id: req.user._id,
        name: req.user.name,
      },
      updatedAt: updated.updatedAt,
    });

    return res.status(200).json({
      success: true,
      workspace: updated,
    });
  } catch (error) {
    next(error);
  }
};

const createVersion = async (req, res, next) => {
  try {
    const workspace = await loadWorkspaceForParticipant(
      req.params.id,
      req.user._id,
      res
    );
    if (!workspace) return;

    const snapshotContent =
      typeof req.body.content === 'string' ? req.body.content : workspace.content;
    if (typeof req.body.content === 'string') {
      workspace.content = snapshotContent;
    }

    const nextVersionNumber =
      workspace.versions.length > 0
        ? Math.max(...workspace.versions.map((v) => v.versionNumber)) + 1
        : 1;

    workspace.versions.push({
      versionNumber: nextVersionNumber,
      content: snapshotContent,
      message: req.body.message.trim(),
      author: req.user._id,
      createdAt: new Date(),
    });

    await workspace.save();

    const updated = await populateWorkspace(Workspace.findById(workspace._id));
    const latestVersion = updated.versions[updated.versions.length - 1];

    emitToWorkspace(req.app, workspace._id, 'version_updated', {
      workspaceId: workspace._id.toString(),
      action: 'created',
      version: latestVersion,
      workspace: updated,
    });

    return res.status(201).json({
      success: true,
      version: latestVersion,
      workspace: updated,
    });
  } catch (error) {
    next(error);
  }
};

const restoreVersion = async (req, res, next) => {
  try {
    const workspace = await loadWorkspaceForParticipant(
      req.params.id,
      req.user._id,
      res
    );
    if (!workspace) return;

    const targetVersion = workspace.versions.id(req.params.versionId);
    if (!targetVersion) {
      return res.status(404).json({
        success: false,
        message: 'Version not found',
        errors: [],
      });
    }

    workspace.content = targetVersion.content;
    await workspace.save();

    const updated = await populateWorkspace(Workspace.findById(workspace._id));
    const restoredVersion = updated.versions.id(req.params.versionId);

    emitToWorkspace(req.app, workspace._id, 'version_updated', {
      workspaceId: workspace._id.toString(),
      action: 'restored',
      version: restoredVersion,
      restoredBy: {
        _id: req.user._id,
        name: req.user.name,
      },
      workspace: updated,
    });

    emitToWorkspace(req.app, workspace._id, 'workspace_edited', {
      workspaceId: workspace._id.toString(),
      content: updated.content,
      editor: {
        _id: req.user._id,
        name: req.user.name,
      },
      updatedAt: updated.updatedAt,
    });

    return res.status(200).json({
      success: true,
      message: `Restored to version v${restoredVersion.versionNumber}`,
      restoredVersion,
      workspace: updated,
    });
  } catch (error) {
    next(error);
  }
};

const inviteParticipant = async (req, res, next) => {
  try {
    const workspace = await loadWorkspaceForParticipant(
      req.params.id,
      req.user._id,
      res
    );
    if (!workspace) return;

    if (workspace.participants.length >= 3) {
      return res.status(400).json({
        success: false,
        message: 'Workspace already has the maximum of 3 participants',
        errors: [],
      });
    }

    const { userId, email } = req.body;
    let targetUser = null;

    if (userId) {
      targetUser = await User.findById(userId).select('name email bio reputationPoints');
    } else if (email) {
      targetUser = await User.findOne({ email: email.toLowerCase().trim() }).select(
        'name email bio reputationPoints'
      );
    }

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: 'User to invite not found',
        errors: [],
      });
    }

    if (isParticipant(workspace, targetUser._id)) {
      return res.status(400).json({
        success: false,
        message: 'User is already a participant in this workspace',
        errors: [],
      });
    }

    workspace.participants.push(targetUser._id);
    await workspace.save();

    const updated = await populateWorkspace(Workspace.findById(workspace._id));

    emitToWorkspace(req.app, workspace._id, 'member_invited', {
      workspaceId: workspace._id.toString(),
      invitedUser: targetUser,
      invitedBy: {
        _id: req.user._id,
        name: req.user.name,
      },
      participants: updated.participants,
      workspace: updated,
    });

    return res.status(200).json({
      success: true,
      message: `${targetUser.name} invited to workspace`,
      invitedUser: targetUser,
      workspace: updated,
    });
  } catch (error) {
    next(error);
  }
};

const completeWorkspace = async (req, res, next) => {
  try {
    const workspace = await loadWorkspaceForParticipant(
      req.params.id,
      req.user._id,
      res
    );
    if (!workspace) return;

    if (workspace.status === 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Workspace is already marked as completed',
        errors: [],
      });
    }

    workspace.status = 'completed';
    workspace.completedAt = new Date();
    workspace.completedBy = req.user._id;
    await workspace.save();

    const participantIds = workspace.participants.map((p) => p._id || p);
    await User.updateMany(
      { _id: { $in: participantIds } },
      { $inc: { reputationPoints: COMPLETION_REPUTATION_BONUS } }
    );

    const updated = await populateWorkspace(Workspace.findById(workspace._id));

    emitToWorkspace(req.app, workspace._id, 'workspace_completed', {
      workspaceId: workspace._id.toString(),
      completedBy: {
        _id: req.user._id,
        name: req.user.name,
      },
      pointsAwarded: COMPLETION_REPUTATION_BONUS,
      workspace: updated,
    });

    return res.status(200).json({
      success: true,
      message: `Workspace marked as completed (+${COMPLETION_REPUTATION_BONUS} reputation points awarded to all participants)`,
      pointsAwarded: COMPLETION_REPUTATION_BONUS,
      workspace: updated,
    });
  } catch (error) {
    next(error);
  }
};

const createMessage = async (req, res, next) => {
  try {
    const workspace = await loadWorkspaceForParticipant(
      req.params.id,
      req.user._id,
      res
    );
    if (!workspace) return;

    const message = await Message.create({
      workspace: workspace._id,
      sender: req.user._id,
      text: req.body.text.trim(),
    });

    await message.populate('sender', 'name email reputationPoints');

    emitToWorkspace(req.app, workspace._id, 'receive_message', message);

    return res.status(201).json({
      success: true,
      message,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getWorkspaces,
  getWorkspaceById,
  updateWorkspaceContent,
  createVersion,
  restoreVersion,
  inviteParticipant,
  completeWorkspace,
  createMessage,
};
