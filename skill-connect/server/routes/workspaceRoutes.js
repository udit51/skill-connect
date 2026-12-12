const express = require('express');
const { body, param } = require('express-validator');
const {
  getWorkspaces,
  getWorkspaceById,
  updateWorkspaceContent,
  createVersion,
  restoreVersion,
  inviteParticipant,
  completeWorkspace,
  createMessage,
} = require('../controllers/workspaceController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');

const router = express.Router();

router.get('/', protect, getWorkspaces);

router.get(
  '/:id',
  protect,
  [param('id').isMongoId().withMessage('Invalid workspace ID'), validate],
  getWorkspaceById
);

router.put(
  '/:id/content',
  protect,
  [
    param('id').isMongoId().withMessage('Invalid workspace ID'),
    body('content').isString().withMessage('Content must be a string'),
    validate,
  ],
  updateWorkspaceContent
);

router.post(
  '/:id/versions',
  protect,
  [
    param('id').isMongoId().withMessage('Invalid workspace ID'),
    body('message')
      .trim()
      .notEmpty()
      .withMessage('Commit message is required')
      .isLength({ max: 300 })
      .withMessage('Commit message cannot exceed 300 characters'),
    body('content').optional().isString().withMessage('Content must be a string'),
    validate,
  ],
  createVersion
);

router.post(
  '/:id/versions/:versionId/restore',
  protect,
  [
    param('id').isMongoId().withMessage('Invalid workspace ID'),
    param('versionId').isMongoId().withMessage('Invalid version ID'),
    validate,
  ],
  restoreVersion
);

router.post(
  '/:id/invite',
  protect,
  [
    param('id').isMongoId().withMessage('Invalid workspace ID'),
    body('userId').optional().isMongoId().withMessage('Invalid userId'),
    body('email').optional().trim().isEmail().withMessage('Valid email is required'),
    body().custom((_value, { req }) => {
      if (!req.body.userId && !req.body.email) {
        throw new Error('Either userId or email is required');
      }
      return true;
    }),
    validate,
  ],
  inviteParticipant
);

router.post(
  '/:id/complete',
  protect,
  [param('id').isMongoId().withMessage('Invalid workspace ID'), validate],
  completeWorkspace
);

router.post(
  '/:id/messages',
  protect,
  [
    param('id').isMongoId().withMessage('Invalid workspace ID'),
    body('text')
      .trim()
      .notEmpty()
      .withMessage('Message text is required')
      .isLength({ max: 2000 })
      .withMessage('Message cannot exceed 2000 characters'),
    validate,
  ],
  createMessage
);

module.exports = router;
