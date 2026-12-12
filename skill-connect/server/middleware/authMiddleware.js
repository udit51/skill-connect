const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { isTokenBlacklisted } = require('../config/redis');

const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, no token provided',
        errors: [],
      });
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, invalid token format',
        errors: [],
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(
        token,
        process.env.JWT_SECRET || 'your_super_secret_jwt_key'
      );
    } catch (err) {
      const message =
        err.name === 'TokenExpiredError'
          ? 'Not authorized, token expired'
          : 'Not authorized, token invalid';
      return res.status(401).json({
        success: false,
        message,
        errors: [],
      });
    }

    const blacklisted = await isTokenBlacklisted({
      token,
      jti: decoded.jti,
    });
    if (blacklisted) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, token has been revoked',
        errors: [],
      });
    }

    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, user not found',
        errors: [],
      });
    }

    req.user = user;
    req.token = token;
    req.tokenPayload = decoded;
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = { protect };
