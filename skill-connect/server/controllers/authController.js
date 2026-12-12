const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { blacklistToken } = require('../config/redis');

const generateToken = (userId) => {
  const jti = crypto.randomUUID();
  const secret = process.env.JWT_SECRET || 'your_super_secret_jwt_key';
  return jwt.sign({ id: userId, jti }, secret, { expiresIn: '7d' });
};

const register = async (req, res, next) => {
  try {
    const { name, email, password, bio } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered',
        errors: [{ field: 'email', message: 'Email already registered' }],
      });
    }

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      bio: bio ? bio.trim() : '',
    });

    const token = generateToken(user._id);

    return res.status(201).json({
      success: true,
      token,
      user: user.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
        errors: [],
      });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
        errors: [],
      });
    }

    const token = generateToken(user._id);

    return res.status(200).json({
      success: true,
      token,
      user: user.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};

const logout = async (req, res, next) => {
  try {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const exp = req.tokenPayload?.exp;
    const remainingTtl = exp ? Math.max(1, exp - nowSeconds) : 7 * 24 * 60 * 60;

    await blacklistToken(
      { token: req.token, jti: req.tokenPayload?.jti },
      remainingTtl
    );

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (error) {
    next(error);
  }
};

const getMe = async (req, res) => {
  return res.status(200).json({
    success: true,
    user: req.user,
  });
};

const updateProfile = async (req, res, next) => {
  try {
    const { name, bio } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
        errors: [],
      });
    }

    if (typeof name === 'string') {
      user.name = name.trim();
    }
    if (typeof bio === 'string') {
      user.bio = bio.trim();
    }

    await user.save();

    return res.status(200).json({
      success: true,
      user: user.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};

const searchUsers = async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    const filter = { _id: { $ne: req.user._id } };

    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const users = await User.find(filter)
      .select('name email bio reputationPoints createdAt')
      .sort({ reputationPoints: -1, name: 1 })
      .limit(20);

    return res.status(200).json({
      success: true,
      users,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  logout,
  getMe,
  updateProfile,
  searchUsers,
};
