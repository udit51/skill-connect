const mongoose = require('mongoose');

const versionSchema = new mongoose.Schema(
  {
    versionNumber: {
      type: Number,
      required: true,
    },
    content: {
      type: String,
      default: '',
    },
    message: {
      type: String,
      required: [true, 'Version commit message is required'],
      trim: true,
      maxlength: [300, 'Commit message cannot exceed 300 characters'],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const workspaceSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Workspace title is required'],
      trim: true,
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },
    participants: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
      ],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 3,
        message: 'Workspace cannot have more than 3 participants',
      },
      default: [],
    },
    content: {
      type: String,
      default: '',
    },
    versions: {
      type: [versionSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ['active', 'completed'],
      default: 'active',
    },
    completedAt: {
      type: Date,
      default: null,
    },
    completedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Workspace', workspaceSchema);
