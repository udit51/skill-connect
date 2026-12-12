const express = require('express');
const { body } = require('express-validator');
const {
  register,
  login,
  logout,
  getMe,
  updateProfile,
  searchUsers,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');

const router = express.Router();

router.post(
  '/register',
  [
    body('name')
      .trim()
      .notEmpty()
      .withMessage('Name is required')
      .isLength({ max: 80 })
      .withMessage('Name cannot exceed 80 characters'),
    body('email').trim().isEmail().withMessage('Valid email is required'),
    body('password')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters'),
    body('bio')
      .optional()
      .isString()
      .isLength({ max: 500 })
      .withMessage('Bio cannot exceed 500 characters'),
    validate,
  ],
  register
);

router.post(
  '/login',
  [
    body('email').trim().isEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
    validate,
  ],
  login
);

router.post('/logout', protect, logout);
router.get('/me', protect, getMe);

router.put(
  '/profile',
  protect,
  [
    body('name')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('Name cannot be empty')
      .isLength({ max: 80 })
      .withMessage('Name cannot exceed 80 characters'),
    body('bio')
      .optional()
      .isString()
      .isLength({ max: 500 })
      .withMessage('Bio cannot exceed 500 characters'),
    validate,
  ],
  updateProfile
);

router.get('/users', protect, searchUsers);

module.exports = router;
