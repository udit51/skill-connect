const express = require('express');
const mongoose = require('mongoose');
const { body, param } = require('express-validator');
const {
  getMatches,
  getExchanges,
  createExchange,
  acceptExchange,
  rejectExchange,
} = require('../controllers/exchangeController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');

const router = express.Router();

router.get('/matches', protect, getMatches);
router.get('/', protect, getExchanges);

router.post(
  '/',
  protect,
  [
    body().custom((_value, { req }) => {
      const recipientId = req.body.recipientId || req.body.recipient;
      if (!recipientId || !mongoose.Types.ObjectId.isValid(recipientId)) {
        throw new Error('Valid recipientId is required');
      }
      return true;
    }),
    body('offeredSkillId')
      .optional({ nullable: true })
      .isMongoId()
      .withMessage('Invalid offeredSkillId'),
    body('offeredSkill')
      .optional({ nullable: true })
      .isMongoId()
      .withMessage('Invalid offeredSkill'),
    body('requestedSkillId')
      .optional({ nullable: true })
      .isMongoId()
      .withMessage('Invalid requestedSkillId'),
    body('requestedSkill')
      .optional({ nullable: true })
      .isMongoId()
      .withMessage('Invalid requestedSkill'),
    body('message')
      .optional()
      .isString()
      .isLength({ max: 1000 })
      .withMessage('Message cannot exceed 1000 characters'),
    validate,
  ],
  createExchange
);

router.put(
  '/:id/accept',
  protect,
  [param('id').isMongoId().withMessage('Invalid exchange ID'), validate],
  acceptExchange
);

router.put(
  '/:id/reject',
  protect,
  [param('id').isMongoId().withMessage('Invalid exchange ID'), validate],
  rejectExchange
);

module.exports = router;
