const express = require('express');
const { body, param } = require('express-validator');
const {
  getSkills,
  getMySkills,
  createSkill,
  updateSkill,
  deleteSkill,
} = require('../controllers/skillController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');

const router = express.Router();

router.get('/', getSkills);
router.get('/my', protect, getMySkills);

router.post(
  '/',
  protect,
  [
    body('title')
      .trim()
      .notEmpty()
      .withMessage('Skill title is required')
      .isLength({ max: 100 })
      .withMessage('Title cannot exceed 100 characters'),
    body('category').trim().notEmpty().withMessage('Category is required'),
    body('type')
      .isIn(['offer', 'want'])
      .withMessage('Type must be either offer or want'),
    body('proficiency')
      .isIn(['Beginner', 'Intermediate', 'Advanced', 'Expert'])
      .withMessage(
        'Proficiency must be Beginner, Intermediate, Advanced, or Expert'
      ),
    body('description')
      .optional()
      .isString()
      .isLength({ max: 1000 })
      .withMessage('Description cannot exceed 1000 characters'),
    validate,
  ],
  createSkill
);

router.put(
  '/:id',
  protect,
  [
    param('id').isMongoId().withMessage('Invalid skill ID'),
    body('title')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('Title cannot be empty')
      .isLength({ max: 100 })
      .withMessage('Title cannot exceed 100 characters'),
    body('category')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('Category cannot be empty'),
    body('type')
      .optional()
      .isIn(['offer', 'want'])
      .withMessage('Type must be either offer or want'),
    body('proficiency')
      .optional()
      .isIn(['Beginner', 'Intermediate', 'Advanced', 'Expert'])
      .withMessage(
        'Proficiency must be Beginner, Intermediate, Advanced, or Expert'
      ),
    body('description')
      .optional()
      .isString()
      .isLength({ max: 1000 })
      .withMessage('Description cannot exceed 1000 characters'),
    validate,
  ],
  updateSkill
);

router.delete(
  '/:id',
  protect,
  [param('id').isMongoId().withMessage('Invalid skill ID'), validate],
  deleteSkill
);

module.exports = router;
